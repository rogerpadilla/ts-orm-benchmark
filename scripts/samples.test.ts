import { expect, test } from 'bun:test';
import { sampleOf } from './samples';

const FLOW = `export function flowOf(db: Db): Flow {
  return {
    insert: () => db.insert(ROWS),
    // A comment on the read.
    read: async () =>
      (
        await db.read()
      ).rows,
    nested: () =>
      db.find({
        limit: 50,
      }),
    delete: async () => {
      const rows = await db.delete();
      return rows;
    },
  };
}
`;

test('a step on one line loses only the arrow the harness calls', () => {
  expect(sampleOf(FLOW, 'insert')).toBe('db.insert(ROWS)');
});

test('a step below its arrow is moved to the margin', () => {
  expect(sampleOf(FLOW, 'nested')).toBe('db.find({\n  limit: 50,\n})');
});

test('a step with a body keeps its braces', () => {
  expect(sampleOf(FLOW, 'delete')).toBe('{\n  const rows = await db.delete();\n  return rows;\n}');
});

test('a step the flow does not have is refused', () => {
  expect(() => sampleOf(FLOW, 'update')).toThrow("no 'update'");
});
