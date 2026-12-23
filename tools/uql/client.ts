import type { SqlQuerierPool } from 'uql-orm';
import type { Session } from '../lifecycle';
import { flowOf } from './flow';

const sessionOf = (pool: SqlQuerierPool): Session => ({ flow: flowOf(pool), close: () => pool.end() });

export async function openPg(connectionString: string): Promise<Session> {
  const { PgQuerierPool } = await import('uql-orm/postgres');
  return sessionOf(new PgQuerierPool({ connectionString, max: 1 }));
}

export async function openBunSql(url: string): Promise<Session> {
  const { BunSqlQuerierPool } = await import('uql-orm/bun-sql');
  return sessionOf(new BunSqlQuerierPool({ url, max: 1 }));
}
