import { defineConfig as ormConfig } from '@prisma/orm-postgres/config';
import { definePrismaConfig } from 'prisma/config';

/** `PRISMA_CONTRACT` points the CLI and the language server at one of the checks' own contracts. */
export default definePrismaConfig({
  orm: ormConfig({ contract: process.env.PRISMA_CONTRACT ?? './tools/prisma/contract.prisma' }),
});
