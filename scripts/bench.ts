/**
 * Measures the lifecycle, `time` or `memory`, and keeps the run in `results/`. Every entry is a worker process per
 * runtime, and they take turns in short blocks, so whatever the machine does meanwhile lands on all of them alike.
 * Flags: README, "Run it".
 */

import { type ChildProcess, spawn } from 'node:child_process';
import { once } from 'node:events';
import { rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { ENTRIES, type Entry, entryNamed } from '../tools';
import { byStep, type Step, STEPS } from '../tools/lifecycle';
import { prepareDatabase } from './fixture';
import { assertIdle, assertSteady, machineOf } from './machine';
import { type MeterName, type Runtime, RUNTIMES } from './meters';
import { arg, flag, root } from './project';
import { publish, type Timing, type Weight } from './results';
import { median, percentile, shuffled, sum } from './stats';
import type { Command, Reply, WorkerData } from './worker';

type Sample = Record<Step, number | null>;

type Worker = { entry: Entry; runtime: Runtime; child: ChildProcess; samples: Sample[] };

/** One level below the root, like `scripts`, so the bundle resolves the same packages its source does. */
const BUILD_DIR = resolve(root, '.bench-build');

const verify = flag('verify');

/** Rounds a worker runs per turn, after a few unrecorded ones: its turn starts on whatever caches the last one left. */
const BLOCK = 25;
const LEAD_IN = 3;

/**
 * Bundled for both runtimes, so neither's TypeScript loader is on the bill, and split, so a worker's chunks import
 * only its own tool.
 */
async function bundleWorker(): Promise<string> {
  rmSync(BUILD_DIR, { recursive: true, force: true });
  const built = await Bun.build({
    entrypoints: [resolve(root, 'scripts/worker.ts')],
    outdir: BUILD_DIR,
    target: 'node',
    packages: 'external',
    external: ['bun'],
    splitting: true,
  });
  if (!built.success) {
    throw new AggregateError(built.logs, 'bundling the worker failed');
  }
  return resolve(BUILD_DIR, 'worker.js');
}

/** The next message, or an error if the worker dies first: a failed assertion ends it. */
async function answer<T>({ child, entry, runtime }: Omit<Worker, 'samples'>): Promise<T> {
  const settled = new AbortController();
  try {
    const [message] = await Promise.race([
      once(child, 'message', { signal: settled.signal }),
      once(child, 'exit', { signal: settled.signal }).then(([code]) => {
        throw new Error(`${entry.name} on ${runtime} exited with ${code}`);
      }),
    ]);
    return message;
  } finally {
    settled.abort();
  }
}

async function start(bundle: string, entry: Entry, runtime: Runtime, meter: MeterName, url: string): Promise<Worker> {
  const data: WorkerData = { entry: entry.name, meter, url };
  const flags = meter === 'heap' ? ['--expose-gc'] : [];
  const child = spawn(runtime, [...flags, bundle, JSON.stringify(data)], {
    stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
    serialization: 'json',
  });
  const worker = { entry, runtime, child, samples: [] };
  await answer(worker);
  return worker;
}

function ask(worker: Worker, command: Command): Promise<Reply> {
  const replied = answer<Reply>(worker);
  worker.child.send(command);
  return replied;
}

async function measure(worker: Worker, skip: number, keep: number): Promise<void> {
  const reply = await ask(worker, { skip, keep });
  if ('samples' in reply) {
    worker.samples.push(...reply.samples);
  }
}

/** Every worker warmed up, then all of them a block at a time, in a new order each cycle. */
async function takeTurns(workers: Worker[], warmup: number, iterations: number): Promise<void> {
  for (const worker of workers) {
    await measure(worker, warmup, 0);
  }
  const cycles = Math.ceil(iterations / BLOCK);
  for (let cycle = 0; cycle < cycles; cycle++) {
    const keep = Math.min(BLOCK, iterations - cycle * BLOCK);
    for (const worker of shuffled(workers)) {
      await measure(worker, LEAD_IN, keep);
    }
    if ((cycle + 1) % Math.ceil(cycles / 5) === 0) {
      console.log(`  ${Math.min(iterations, (cycle + 1) * BLOCK)}/${iterations}`);
    }
  }
}

const kept = (samples: Sample[], step: Step) => samples.flatMap((sample) => sample[step] ?? []);

const stepsOf = ({ samples }: Worker) => byStep((step) => Math.round(median(kept(samples, step))));

function timingOf(worker: Worker): Timing {
  const rounds = worker.samples.map((sample) => sum(STEPS.map((step) => sample[step] ?? 0)));
  return {
    entry: worker.entry.name,
    runtime: worker.runtime,
    steps: stepsOf(worker),
    total: Math.round(median(rounds)),
    p99: Math.round(percentile(rounds, 99)),
    turns: Array.from({ length: Math.ceil(rounds.length / BLOCK) }, (_, turn) =>
      Math.round(median(rounds.slice(turn * BLOCK, (turn + 1) * BLOCK))),
    ),
  };
}

/** Past this share of samples lost, a heavy entry's medians come from its quietest rounds while a light one's do not. */
const MAX_DISCARDED = 0.1;

async function weightOf(worker: Worker, rounds: number): Promise<Weight> {
  const steps = stepsOf(worker);
  const taken = sum(STEPS.map((step) => kept(worker.samples, step).length));
  const discarded = 1 - taken / (worker.samples.length * STEPS.length);
  if (!verify && discarded > MAX_DISCARDED) {
    throw new Error(`${worker.entry.name} lost ${Math.round(discarded * 100)}% of its samples to collections`);
  }
  const reply = await ask(worker, { retain: rounds });
  return {
    entry: worker.entry.name,
    runtime: worker.runtime,
    steps,
    // Not the median round: a round missing one discarded step has no total.
    total: sum(Object.values(steps)),
    discarded: Number(discarded.toFixed(3)),
    retained: 'retained' in reply ? Math.round(reply.retained) : 0,
  };
}

type Plan = { meter: MeterName; runtimes: readonly Runtime[]; iterations: number; warmup: number };

/** Every entry of the plan measured, and what the run was. */
async function run<T>(plan: Plan, rowOf: (worker: Worker, iterations: number) => T | Promise<T>) {
  const { meter, runtimes } = plan;
  const iterations = Number(arg('iterations') ?? (verify ? 3 : plan.iterations));
  const warmup = Number(arg('warmup') ?? (verify ? iterations : plan.warmup));
  // Off Bun its SQL client does not exist.
  const lineup = runtimes.flatMap((runtime) =>
    ENTRIES.filter(({ driver }) => driver === 'pg' || runtime === 'bun').map((entry) => ({ entry, runtime })),
  );

  const { url, postgres } = await prepareDatabase();
  const bundle = await bundleWorker();
  const machine = machineOf(verify ? 0 : await assertIdle());
  console.log(`${meter} on ${postgres}: ${lineup.length} workers, ${iterations} rounds after ${warmup} warmup`);

  const workers: Worker[] = [];
  try {
    for (const { entry, runtime } of lineup) {
      workers.push(await start(bundle, entry, runtime, meter, url));
    }
    await takeTurns(workers, warmup, iterations);
    const rows: T[] = [];
    for (const worker of workers) {
      rows.push(await rowOf(worker, iterations));
    }
    const versions = Object.fromEntries(runtimes.map((runtime) => [runtime, versionOf(runtime)]));
    return { machine, postgres, runtimes: versions, iterations, warmup, rows };
  } finally {
    for (const { child } of workers) {
      child.disconnect();
    }
  }
}

async function time() {
  const timing = await run({ meter: 'time', runtimes: RUNTIMES, iterations: 2000, warmup: 250 }, timingOf);
  console.table(timing.rows.map(({ entry, runtime, total, p99 }) => ({ entry, runtime, total, p99 })));
  if (!verify) {
    assertSteady(timing.rows.filter(({ entry }) => !entryNamed(entry).tool.orm).map(({ turns }) => turns));
  }
  publish('timing', timing);
}

/** Node alone weighs: V8's counter moves on allocation, where on Bun a hundred thousand fresh objects read as zero. */
async function memory() {
  const weights = await run({ meter: 'heap', runtimes: ['node'], iterations: 60, warmup: 1000 }, weightOf);
  console.table(weights.rows.map(({ entry, total, discarded, retained }) => ({ entry, total, discarded, retained })));
  publish('memory', weights);
}

function versionOf(runtime: Runtime): string {
  const { stdout } = Bun.spawnSync([runtime, '--version']);
  return stdout.toString().trim().replace(/^v/, '');
}

await (process.argv[2] === 'memory' ? memory() : time());
