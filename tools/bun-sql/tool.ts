import type { Tool } from '../tool';

export const bunSql = {
  dir: 'bun-sql',
  name: 'bun sql',
  url: 'https://bun.sh/docs/api/sql',
  color: '#a1a1aa',
  logo: 'https://avatars.githubusercontent.com/u/71667065?s=32',
  open: {
    bunSql: async (url) => (await import('./client')).openBunSql(url),
  },
} satisfies Tool;
