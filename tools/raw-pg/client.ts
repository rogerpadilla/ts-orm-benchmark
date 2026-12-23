import pg from 'pg';
import type { Session } from '../lifecycle';
import { flowOf } from './flow';

export async function openPg(connectionString: string): Promise<Session> {
  const pool = new pg.Pool({ connectionString, max: 1 });
  return { flow: flowOf(pool), close: () => pool.end() };
}
