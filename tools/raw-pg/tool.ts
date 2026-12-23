import type { Tool } from '../tool';

export const rawPg = {
  dir: 'raw-pg',
  name: 'raw pg',
  url: 'https://node-postgres.com',
  color: '#8b949e',
  logo: 'https://avatars.githubusercontent.com/u/2947298?s=32',
  open: {
    pg: async (url) => (await import('./client')).openPg(url),
  },
} satisfies Tool;
