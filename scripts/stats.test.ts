import { expect, test } from 'bun:test';
import { median, medianMargin, pairedDifference, percentile, places, shuffled, slowedShare } from './stats';

test('the median of an even count is between its middle two, whatever order they came in', () => {
  expect(median([9, 1, 3, 5])).toBe(4);
});

test('a percentile is a value that was measured', () => {
  expect(percentile([40, 10, 30, 20], 50)).toBe(20);
  expect(percentile([40, 10, 30, 20], 99)).toBe(40);
});

test('identical rounds leave no margin on their median', () => {
  expect(medianMargin([7, 7, 7, 7, 7])).toBe(0);
});

test('a machine that slows down halfway leaves a paired difference alone', () => {
  expect(pairedDifference([15, 15, 105, 105], [10, 10, 100, 100])).toEqual({ value: 5, margin: 0 });
});

test('figures of different runs cannot be paired', () => {
  expect(() => pairedDifference([1, 2], [1])).toThrow('cannot be paired');
});

test('a turn half as slow again as the median counts as slowed', () => {
  expect(slowedShare([10, 10, 10, 15, 16])).toBe(0.2);
});

test('shuffling keeps every item', () => {
  expect(shuffled([1, 2, 3, 4]).sort()).toEqual([1, 2, 3, 4]);
});

test('figures whose intervals overlap share a place, and the next one counts everybody ahead of it', () => {
  const figures = [
    { value: 100, margin: 10 },
    { value: 110, margin: 10 },
    { value: 200, margin: 10 },
  ];
  expect(places(figures)).toEqual([1, 1, 3]);
});
