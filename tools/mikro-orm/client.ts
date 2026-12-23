import { EntityCaseNamingStrategy } from '@mikro-orm/core';
import { MikroORM } from '@mikro-orm/postgresql';
import type { Session } from '../lifecycle';
import { flowOf } from './flow';
import { MikroCompanySchema, MikroUserSchema } from './schema';

export async function openPg(clientUrl: string): Promise<Session> {
  const orm = await MikroORM.init({
    clientUrl,
    entities: [MikroCompanySchema, MikroUserSchema],
    // Same identifiers ("User", "companyId") as every other entry.
    namingStrategy: EntityCaseNamingStrategy,
    pool: { min: 0, max: 1 },
  });
  return { flow: flowOf(orm), close: () => orm.close(true) };
}
