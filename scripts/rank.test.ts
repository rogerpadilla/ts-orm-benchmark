import { expect, test } from 'bun:test';
import { rank } from './rank';

test('each entry is ranked by what it adds to its own floor, floors first', () => {
  const measured = [
    { entry: 'UQL', total: 150 },
    { entry: 'raw pg', total: 100 },
    { entry: 'bun sql', total: 60 },
    { entry: 'UQL (bunSql)', total: 90 },
  ];
  const rows = rank(measured, (row, floor) => ({ value: row.total - floor.total, margin: 0 }));
  expect(rows.map(({ entry, adds }) => [entry.name, adds.value])).toEqual([
    ['bun sql', 0],
    ['raw pg', 0],
    ['UQL (bunSql)', 30],
    ['UQL', 50],
  ]);
});

test('a run without the floor an entry needs is refused', () => {
  expect(() => rank([{ entry: 'UQL', total: 150 }], () => ({ value: 0, margin: 0 }))).toThrow('no floor');
});
