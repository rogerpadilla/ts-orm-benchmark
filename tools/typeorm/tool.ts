import type { Tool } from '../tool';

export const typeorm = {
  dir: 'typeorm',
  name: 'TypeORM',
  url: 'https://typeorm.io',
  color: '#ff7733',
  logo: 'https://avatars.githubusercontent.com/u/20165699?s=32',
  open: {
    pg: async (url) => (await import('./client')).openPg(url),
  },
  orm: { pkg: 'typeorm', definitions: { TypeORM: 'definitions.ts' } },
} satisfies Tool;
