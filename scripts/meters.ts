/** What a step is measured in. The worker runs the same rounds whichever it is given. */

import { PerformanceObserver } from 'node:perf_hooks';

/** Bun first: it is the only runtime every entry loads on, so the main tables are its. */
export const RUNTIMES = ['bun', 'node'] as const;

export type Runtime = (typeof RUNTIMES)[number];

/** Brackets one step. `stop` returns what it cost, or nothing when the sample cannot be trusted. */
export type Meter = { start(): void; stop(): number | undefined };

export type MeterName = 'time' | 'heap';

function time(): Meter {
  let from = 0n;
  return {
    start: () => {
      from = process.hrtime.bigint();
    },
    stop: () => Number(process.hrtime.bigint() - from) / 1000,
  };
}

/**
 * KB allocated: the heap only grows until a collection, so the difference either side of a step is what it allocated,
 * and a step one landed in is discarded. Nothing is forced: collecting frees compiled code, and every step after pays
 * for it. The observer is told late, so the sample after can be discarded too.
 */
function heap(): Meter {
  let collections = 0;
  new PerformanceObserver(() => {
    collections++;
  }).observe({ entryTypes: ['gc'] });

  let seen = 0;
  let from = 0;
  return {
    start: () => {
      seen = collections;
      from = process.memoryUsage().heapUsed;
    },
    stop: () => {
      const allocated = process.memoryUsage().heapUsed - from;
      return collections === seen && allocated > 0 ? allocated / 1024 : undefined;
    },
  };
}

export const METERS: Record<MeterName, () => Meter> = { time, heap };
