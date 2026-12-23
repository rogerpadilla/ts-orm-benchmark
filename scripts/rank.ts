/** Each entry set against its own driver's floor, which is what the report orders and publishes. */

import { type Entry, entryNamed, floorOf } from '../tools';
import type { Results } from './results';
import { type Interval, pairedDifference } from './stats';

export type Row<T> = T & { entry: Entry; isFloor: boolean; adds: Interval };

/** Each entry against its own driver's floor: floors first as the reference, then by what each tool adds. */
export function rank<T extends { entry: string; total: number }>(
  measured: readonly T[],
  above: (row: T, floor: T) => Interval,
): Row<T>[] {
  const rows = measured.map((row) => {
    const entry = entryNamed(row.entry);
    const floor = measured.find((candidate) => candidate.entry === floorOf(entry).name);
    if (!floor) {
      throw new TypeError(`the run has no floor to measure ${row.entry} against`);
    }
    return { ...row, entry, isFloor: !entry.tool.orm, adds: above(row, floor) };
  });
  return [
    ...rows.filter(({ isFloor }) => isFloor).sort((a, b) => a.total - b.total),
    ...rows.filter(({ isFloor }) => !isFloor).sort((a, b) => a.adds.value - b.adds.value),
  ];
}

export const competitorsOf = <T extends { isFloor: boolean }>(rows: readonly T[]) =>
  rows.filter(({ isFloor }) => !isFloor);

export const rankWeights = (rows: Results['memory']['rows']) =>
  rank(rows, (row, floor) => ({ value: row.total - floor.total, margin: 0 }));

/**
 * The timings of the first runtime, the only one every entry loads on, compared turn by turn, so whatever else the
 * machine was doing cancels.
 */
export const mainRows = ({ rows, runtimes }: Results['timing']) =>
  rank(
    rows.filter(({ runtime }) => runtime === Object.keys(runtimes)[0]),
    (row, floor) => {
      const { value, margin } = pairedDifference(row.turns, floor.turns);
      return { value: Math.round(value), margin: Math.round(margin) };
    },
  );
