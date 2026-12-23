/**
 * One entry on one runtime, in a process of its own: it loads only that entry's tool, so neither another tool's heap
 * nor its compiled code is on the bill. `bench.ts` says when to run rounds, so that only one worker ever is.
 */

import pg from 'pg';
import { entryNamed } from '../tools';
import { byStep, checkStep, type Step, STEPS } from '../tools/lifecycle';
import { resetFixture } from './fixture';
import { METERS, type MeterName } from './meters';

export type WorkerData = { entry: string; meter: MeterName; url: string };

/** `keep` rounds after `skip` that are run and asserted like the rest, and not recorded. */
export type Rounds = { skip: number; keep: number };

export type Command = Rounds | { retain: number };

/** Each kept round's steps, `null` where the meter discarded one; or the KB left after `retain` rounds. */
export type Reply = { samples: Record<Step, number | null>[] } | { retained: number };

const { entry, meter: meterName, url }: WorkerData = JSON.parse(process.argv[2]);

const admin = new pg.Pool({ connectionString: url, max: 1 });
const { flow, close } = await entryNamed(entry).open(url);
const meter = METERS[meterName]();

async function round(): Promise<Record<Step, number | null>> {
  await resetFixture(admin);
  const sample = byStep((): number | null => null);
  for (const step of STEPS) {
    const run = flow[step];
    meter.start();
    const returned = await run();
    sample[step] = meter.stop() ?? null;
    checkStep(entry, step, returned);
  }
  return sample;
}

async function measure({ skip, keep }: Rounds): Promise<Reply> {
  const samples: Record<Step, number | null>[] = [];
  for (let i = 0; i < skip + keep; i++) {
    const sample = await round();
    if (i >= skip) {
      samples.push(sample);
    }
  }
  return { samples };
}

/** Node only has it under `--expose-gc`; without it, garbage would be reported as retention. */
function collect(): number {
  if (typeof globalThis.gc !== 'function') {
    throw new Error('measuring retention needs --expose-gc');
  }
  globalThis.gc();
  return process.memoryUsage().heapUsed / 1024;
}

async function retain(rounds: number): Promise<Reply> {
  const before = collect();
  for (let i = 0; i < rounds; i++) {
    await round();
  }
  return { retained: collect() - before };
}

const reply = (message: Reply) => process.send?.(message);

process.on('message', async (command: Command) => {
  reply('retain' in command ? await retain(command.retain) : await measure(command));
});

process.on('disconnect', async () => {
  await Promise.all([close(), admin.end()]);
  process.exit();
});

process.send?.('ready');
