/**
 * What a run leaves behind: one file per check in `results/`, the only thing the report is made from. Rewording or
 * restyling the report never needs a new measurement, and every figure can be traced to the run that produced it.
 */

import { resolve } from 'node:path';
import type { Step } from '../tools/lifecycle';
import type { RenameMention } from './catalogue';
import type { Machine } from './machine';
import type { Runtime } from './meters';
import { flag, installedVersions, readJson, root, writeJson } from './project';

/** What every result says about where it came from. */
type Provenance = { measured: string; versions: Record<string, string> };

type Run = Provenance & {
  machine: Machine;
  postgres: string;
  runtimes: Partial<Record<Runtime, string>>;
  iterations: number;
  warmup: number;
};

/** One entry on one runtime. `total` is a whole lifecycle; the steps are medians of their own. */
type Measured = { entry: string; runtime: Runtime; steps: Record<Step, number>; total: number };

/** In µs. `total` is the median round, and `turns` the median round of each turn, in the order every entry took them. */
export type Timing = Measured & { p99: number; turns: number[] };

/** In KB. `discarded` is the share of samples a collection landed in, `retained` what outlives the rounds. */
export type Weight = Measured & { discarded: number; retained: number };

export type Verdict = 'caught' | 'missed' | 'n/a';

type Probe = { id: string; what: string };

/** What uql-orm.dev shows live: the probes, each tool's folder, and the files its page opens or imports. */
type Scored<P = Probe> = Provenance & { probes: readonly P[]; stems: Record<string, string>; files: string[] };

export type Results = {
  timing: Run & { rows: Timing[] };
  memory: Run & { rows: Weight[] };
  queries: Scored & { entries: Record<string, Verdict[]> };
  definitions: Scored & { entries: Record<string, Verdict[]>; instantiations: Record<string, number> };
  renames: Scored<Probe & { group: string }> & {
    renames: readonly { from: string; to: string }[];
    groups: Record<string, string>;
    /** The compiler options of each directory that is a project of its own. */
    projects: Record<string, Record<string, unknown>>;
    /** Offsets in each renamed file where each member's new name was written, so the renames can be replayed. */
    edits: Record<string, Record<string, number[]>>;
    entries: Record<string, RenameMention[]>;
  };
};

export type ResultName = keyof Results;

export const RESULT_NAMES = ['timing', 'memory', 'queries', 'definitions', 'renames'] as const satisfies ResultName[];

const pathOf = (name: ResultName) => resolve(root, 'results', `${name}.json`);

export const readResults = (): Results => ({
  timing: readJson(pathOf('timing')),
  memory: readJson(pathOf('memory')),
  queries: readJson(pathOf('queries')),
  definitions: readJson(pathOf('definitions')),
  renames: readJson(pathOf('renames')),
});

/** How every check ends: `--verify` asserts and writes nothing, and anything else is stamped and kept. */
export function publish<N extends ResultName>(name: N, result: Omit<Results[N], keyof Provenance>): void {
  if (flag('verify')) {
    console.log(`\n${name}: verified, nothing written`);
    return;
  }
  writeJson(pathOf(name), { measured: new Date().toISOString(), versions: installedVersions(), ...result });
  console.log(`\nresults/${name}.json written; \`bun run report\` renders it`);
}
