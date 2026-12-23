import type { Tool } from '../tool';

export const prisma = {
  dir: 'prisma',
  name: 'Prisma',
  url: 'https://www.prisma.io',
  color: '#5a67d8',
  logo: 'https://avatars.githubusercontent.com/u/17219288?s=32',
  open: {
    pg: async (url) => (await import('./client')).openPg(url),
  },
  orm: { pkg: 'prisma', definitions: { Prisma: 'definitions.prisma' } },
} satisfies Tool;
