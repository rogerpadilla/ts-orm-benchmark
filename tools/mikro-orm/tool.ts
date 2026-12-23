import type { Tool } from '../tool';

export const mikroOrm = {
  dir: 'mikro-orm',
  name: 'MikroORM',
  url: 'https://mikro-orm.io',
  color: '#1abc9c',
  logo: 'https://mikro-orm.io/img/logo.svg',
  open: {
    pg: async (url) => (await import('./client')).openPg(url),
  },
  orm: { pkg: '@mikro-orm/postgresql', definitions: { MikroORM: 'definitions.ts' } },
} satisfies Tool;
