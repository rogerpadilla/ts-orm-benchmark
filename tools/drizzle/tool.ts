import type { Tool } from '../tool';

export const drizzle = {
  dir: 'drizzle',
  name: 'Drizzle',
  url: 'https://orm.drizzle.team',
  color: '#7ab82d',
  logo: 'https://avatars.githubusercontent.com/u/108468352?s=32',
  open: {
    pg: async (url) => (await import('./client')).openPg(url),
    bunSql: async (url) => (await import('./client')).openBunSql(url),
  },
  orm: { pkg: 'drizzle-orm', definitions: { Drizzle: 'definitions.ts' } },
} satisfies Tool;
