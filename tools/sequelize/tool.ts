import type { Tool } from '../tool';

export const sequelize = {
  dir: 'sequelize',
  name: 'Sequelize',
  url: 'https://sequelize.org',
  color: '#02afef',
  logo: 'https://avatars.githubusercontent.com/u/3591786?s=32',
  open: {
    pg: async (url) => (await import('./client')).openPg(url),
  },
  orm: { pkg: 'sequelize', definitions: { Sequelize: 'definitions.ts' } },
} satisfies Tool;
