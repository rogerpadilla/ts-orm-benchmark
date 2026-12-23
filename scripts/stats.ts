/** How a sample is summarised, and when two figures can be told apart. */

/** A measured figure with the half-width of its 95% interval, so nothing is compared on its median alone. */
export type Interval = { value: number; margin: number };

const sortedAsc = (values: readonly number[]) => [...values].sort((a, b) => a - b);

export const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

/** Median, not mean: one GC pause during a run would otherwise dominate the number. */
export function median(values: readonly number[]): number {
  const sorted = sortedAsc(values);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Nearest-rank, so every percentile reported is a round that actually happened rather than an average. */
export const percentile = (values: readonly number[], p: number) =>
  sortedAsc(values)[Math.min(values.length, Math.ceil((p / 100) * values.length)) - 1];

/** Half-width of the distribution-free 95% interval of a median. */
export function medianMargin(values: readonly number[]): number {
  const sorted = sortedAsc(values);
  const mid = sorted.length >> 1;
  const half = Math.ceil((1.96 * Math.sqrt(sorted.length)) / 2);
  return (sorted[Math.min(sorted.length - 1, mid + half)] - sorted[Math.max(0, mid - half)]) / 2;
}

/**
 * How far `a` sits above `b`, from pairs measured side by side: whatever slowed the machine for one pair slowed both
 * of its halves, so it cancels, where the difference of two medians of the whole run would keep it.
 */
export function pairedDifference(a: readonly number[], b: readonly number[]): Interval {
  if (a.length !== b.length) {
    throw new TypeError(`${a.length} figures cannot be paired with ${b.length}`);
  }
  const differences = a.map((value, i) => value - b[i]);
  return { value: median(differences), margin: medianMargin(differences) };
}

/** The share of `values` over half as slow again as their median. */
export function slowedShare(values: readonly number[]): number {
  const usual = median(values);
  return values.filter((value) => value > 1.5 * usual).length / values.length;
}

/** A new order each time, so nothing always runs after the same neighbour. */
export function shuffled<T>(items: readonly T[]): T[] {
  return items
    .map((item) => ({ item, at: Math.random() }))
    .sort((a, b) => a.at - b.at)
    .map(({ item }) => item);
}

/**
 * One more than the number of figures measurably smaller, for each: two whose intervals overlap share a place instead
 * of being ordered by noise. Same rule LMArena ranks models by.
 */
export const places = (figures: readonly Interval[]): number[] =>
  figures.map((a) => 1 + figures.filter((b) => b.value + b.margin < a.value - a.margin).length);
