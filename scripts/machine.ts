/** What is being measured on, and whether anything else is using it. */

import { cpus } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';
import { slowedShare } from './stats';

export type Machine = {
  cpu: string;
  cores: number;
  /** Cores busy before the run, which is everything that is not the benchmark. */
  busyBefore: number;
};

const read = () =>
  cpus().reduce(
    (total, { times }) => ({
      idle: total.idle + times.idle,
      all: total.all + times.user + times.nice + times.sys + times.idle + times.irq,
    }),
    { idle: 0, all: 0 },
  );

/** The share of the machine other programs may hold: past it they take the fast cores from what is measured. */
const MAX_BUSY = 0.25;

/** The cores in use now, or an error if they are too many to measure beside. */
export async function assertIdle(): Promise<number> {
  const from = read();
  await sleep(3000);
  const to = read();
  const cores = cpus().length;
  const busy = Number((cores * (1 - (to.idle - from.idle) / (to.all - from.all))).toFixed(1));
  if (busy > MAX_BUSY * cores) {
    throw new Error(
      `other programs keep ${busy} of ${cores} cores busy, so these timings would measure them too. ` +
        'Close what is running and try again, or pass --verify to only check the steps.',
    );
  }
  return busy;
}

/** The share of a driver's own turns that may run slow: past it something else loaded the machine partway. */
const MAX_SLOWED = 0.2;

/** Judged on the drivers alone, so whether a run is kept never depends on how an ORM did in it. */
export function assertSteady(turnsOfDrivers: readonly (readonly number[])[]): void {
  const slowed = Math.max(...turnsOfDrivers.map(slowedShare));
  if (slowed > MAX_SLOWED) {
    throw new Error(`${Math.round(slowed * 100)}% of a driver's turns ran slow, so something else loaded the machine`);
  }
}

export const machineOf = (busyBefore: number): Machine => ({ cpu: cpus()[0].model, cores: cpus().length, busyBefore });
