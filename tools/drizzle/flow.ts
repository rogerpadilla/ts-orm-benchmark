import { asc, eq, gt } from 'drizzle-orm';
import type { PgDatabase, PgQueryResultHKT, PgQueryResultKind } from 'drizzle-orm/pg-core';
import { type Flow, NESTED_LIMIT, NEW_USERS, READ_LIMIT, UPDATE_NAME } from '../lifecycle';
import { type drizzleSchema, drizzleUsers } from './schema';

/** Same builder on both drivers; only how each reports affected rows differs. */
export function flowOf<H extends PgQueryResultHKT>(
  db: PgDatabase<H, typeof drizzleSchema>,
  affected: (result: PgQueryResultKind<H, never>) => number,
): Flow {
  return {
    insert: () => db.insert(drizzleUsers).values(NEW_USERS).returning({ id: drizzleUsers.id }),
    read: () =>
      db
        .select({
          id: drizzleUsers.id,
          name: drizzleUsers.name,
          email: drizzleUsers.email,
          companyId: drizzleUsers.companyId,
          createdAt: drizzleUsers.createdAt,
        })
        .from(drizzleUsers)
        .where(gt(drizzleUsers.companyId, 0))
        .orderBy(asc(drizzleUsers.id))
        .limit(READ_LIMIT),
    update: async () =>
      affected(await db.update(drizzleUsers).set({ name: UPDATE_NAME }).where(eq(drizzleUsers.id, 1))),
    readAgain: async () =>
      (
        await db
          .select({ id: drizzleUsers.id, name: drizzleUsers.name })
          .from(drizzleUsers)
          .where(eq(drizzleUsers.id, 1))
      )[0],
    nested: () =>
      db.query.Company.findMany({
        columns: { id: true, name: true },
        with: { users: { columns: { id: true, name: true } } },
        where: (t, { lte }) => lte(t.id, NESTED_LIMIT),
        orderBy: (t, { asc: a }) => a(t.id),
      }),
    delete: async () => affected(await db.delete(drizzleUsers).where(eq(drizzleUsers.id, 1))),
    readEmpty: async () =>
      (await db.select({ id: drizzleUsers.id }).from(drizzleUsers).where(eq(drizzleUsers.id, 1)))[0],
  };
}
