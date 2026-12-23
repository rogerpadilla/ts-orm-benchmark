import { SQL } from 'bun';
import type { Session } from '../lifecycle';
import { flowOf } from './flow';

export async function openBunSql(url: string): Promise<Session> {
  const sql = new SQL(url, { max: 1 });
  return { flow: flowOf(sql), close: () => sql.end() };
}
