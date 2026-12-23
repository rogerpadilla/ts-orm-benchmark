import { expect, test } from 'bun:test';
import { replaceMarked, sharedVersions } from './report';

test('results of different versions do not make one report', () => {
  const results = { timing: { versions: { Prisma: '8.0.1' } }, memory: { versions: { Prisma: '7.10.1' } } };
  expect(() => sharedVersions(results)).toThrow('memory has Prisma 7.10.1, not 8.0.1');
});

test('a block is replaced between its markers and nowhere else', () => {
  const readme = 'a\n<!-- bench:x -->\nold\n<!-- /bench:x -->\nb';
  expect(replaceMarked(readme, 'x', 'new')).toBe('a\n<!-- bench:x -->\nnew\n<!-- /bench:x -->\nb');
});
