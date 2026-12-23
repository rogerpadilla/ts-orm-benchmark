import { DataSource } from 'typeorm';
import type { Session } from '../lifecycle';
import { flowOf } from './flow';
import { TypeORMCompanySchema, TypeORMUserSchema } from './schema';

export async function openPg(url: string): Promise<Session> {
  const db = new DataSource({
    type: 'postgres',
    url,
    entities: [TypeORMCompanySchema, TypeORMUserSchema],
    synchronize: false,
    logging: false,
    installExtensions: false,
    extra: { max: 1 },
  });
  await db.initialize();
  return { flow: flowOf(db), close: () => db.destroy() };
}
