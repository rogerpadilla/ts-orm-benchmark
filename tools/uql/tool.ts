import type { Tool } from '../tool';

export const uql = {
  dir: 'uql',
  name: 'UQL',
  url: 'https://uql-orm.dev',
  color: '#5b6abf',
  logo: 'assets/uql-icon.svg',
  open: {
    pg: async (url) => (await import('./client')).openPg(url),
    bunSql: async (url) => (await import('./client')).openBunSql(url),
  },
  orm: {
    pkg: 'uql-orm',
    definitions: { 'UQL (decorators)': 'definitions.ts', 'UQL (schema)': 'definitions-schema.ts' },
  },
} satisfies Tool;
