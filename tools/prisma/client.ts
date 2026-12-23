import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';
import type { Session } from '../lifecycle';
import type { Contract } from './contract';
import contractJson from './contract.json' with { type: 'json' };
import { flowOf } from './flow';

export async function openPg(url: string): Promise<Session> {
  const db = postgres({ contract: contractFromJson<Contract>(contractJson), url, poolOptions: { max: 1 } });
  return { flow: flowOf(db), close: () => db.close() };
}
