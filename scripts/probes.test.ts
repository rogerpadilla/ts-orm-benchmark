import { expect, test } from 'bun:test';
import { inCatalogueOrder, marksIn } from './probes';

const PROBES = [
  { id: 'a', what: 'First thing' },
  { id: 'b', what: 'Second thing' },
];

test('a marker owns the code under it up to a blank line or the next marker', () => {
  const source = ['// Second thing', 'one', 'two', '// First thing | x -> y', 'three', '', 'four'].join('\n');
  expect(marksIn(source, 'f.ts', PROBES).map(({ id, from, to, note }) => ({ id, from, to, note }))).toEqual([
    { id: 'b', from: 1, to: 2, note: undefined },
    { id: 'a', from: 4, to: 4, note: 'x -> y' },
  ]);
});

test('a marker owns nothing indented less than it is', () => {
  const source = ['{', '  // First thing', '  one', '}'].join('\n');
  expect(marksIn(source, 'f.ts', PROBES).map(({ from, to }) => [from, to])).toEqual([[2, 2]]);
});

test('a probe that does not apply says why and owns no code', () => {
  const [mark] = marksIn('// First thing | n/a: no such API\nx', 'f.ts', PROBES);
  expect(mark).toMatchObject({ na: 'no such API', from: 1, to: 0 });
});

test('a marker over no code is refused', () => {
  expect(() => marksIn('// First thing\n\nx', 'f.ts', PROBES)).toThrow("'First thing' marks no code");
});

test('every probe has to be marked, once', () => {
  const marks = marksIn('// First thing\nx', 'f.ts', PROBES);
  expect(() => inCatalogueOrder(marks, PROBES, 'Tool')).toThrow('Second thing');
});
