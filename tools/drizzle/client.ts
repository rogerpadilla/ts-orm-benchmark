import { isRow, type Session } from '../lifecycle';
import { flowOf } from './flow';
import { drizzleSchema } from './schema';

export async function openPg(connectionString: string): Promise<Session> {
  const [{ default: pg }, { drizzle }] = await Promise.all([import('pg'), import('drizzle-orm/node-postgres')]);
  const pool = new pg.Pool({ connectionString, max: 1 });
  const db = drizzle(pool, { schema: drizzleSchema });
  return { flow: flowOf(db, ({ rowCount }) => rowCount ?? 0), close: () => pool.end() };
}

/** Bun's result carries `count`, which Drizzle's type for it leaves out. */
const countOf = (result: unknown): number =>
  isRow(result) && 'count' in result && typeof result.count === 'number' ? result.count : 0;

export async function openBunSql(url: string): Promise<Session> {
  const [{ SQL }, { drizzle }] = await Promise.all([import('bun'), import('drizzle-orm/bun-sql')]);
  const client = new SQL(url, { max: 1 });
  const db = drizzle(client, { schema: drizzleSchema });
  return { flow: flowOf(db, countOf), close: () => client.end() };
}
