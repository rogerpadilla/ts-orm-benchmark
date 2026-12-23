import type { SQL } from 'bun';
import { type FlatRow, type Flow, NESTED_LIMIT, NEW_USERS, nestFlatRows, READ_LIMIT, UPDATE_NAME } from '../lifecycle';

export function flowOf(sql: SQL): Flow {
  // Table names are literal: interpolating them would bind them as values, or escape them on every call.
  return {
    // Bun expands an array of objects into the column list and the VALUES tuples itself.
    insert: () => sql`INSERT INTO "User" ${sql(NEW_USERS)} RETURNING id`,
    read: () =>
      sql`SELECT id,name,email,"companyId","createdAt" FROM "User" WHERE "companyId" > 0 ORDER BY id LIMIT ${READ_LIMIT}`,
    update: async () => (await sql`UPDATE "User" SET name=${UPDATE_NAME} WHERE id=1`).count,
    readAgain: async () => (await sql`SELECT id,name FROM "User" WHERE id=1`)[0],
    nested: async () => {
      const rows: FlatRow[] = await sql`
        SELECT c.id AS "cId", c.name AS "cName", u.id AS "uId", u.name AS "uName"
        FROM "Company" c LEFT JOIN "User" u ON u."companyId" = c.id
        WHERE c.id <= ${NESTED_LIMIT} ORDER BY c.id
      `;
      return nestFlatRows(rows);
    },
    delete: async () => (await sql`DELETE FROM "User" WHERE id=1`).count,
    readEmpty: async () => (await sql`SELECT id FROM "User" WHERE id=1`)[0],
  };
}
