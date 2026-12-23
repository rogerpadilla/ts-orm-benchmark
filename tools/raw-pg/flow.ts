import type pg from 'pg';
import { type FlatRow, type Flow, NESTED_LIMIT, NEW_USERS, nestFlatRows, READ_LIMIT, UPDATE_NAME } from '../lifecycle';

export function flowOf(db: pg.Pool): Flow {
  // Hoisted: the statement is constant, so a hand-written implementation would build it once.
  const insertSql = `INSERT INTO "User" (name,email,"companyId","createdAt") VALUES ${NEW_USERS.map(
    (_, i) => `($${i * 4 + 1},$${i * 4 + 2},$${i * 4 + 3},$${i * 4 + 4})`,
  ).join(',')} RETURNING id`;
  const insertParams = NEW_USERS.flatMap((u) => [u.name, u.email, u.companyId, u.createdAt]);
  return {
    insert: async () => (await db.query(insertSql, insertParams)).rows,
    read: async () =>
      (
        await db.query(
          `SELECT id,name,email,"companyId","createdAt" FROM "User" WHERE "companyId" > $1 ORDER BY id LIMIT $2`,
          [0, READ_LIMIT],
        )
      ).rows,
    update: async () => (await db.query(`UPDATE "User" SET name=$1 WHERE id=$2`, [UPDATE_NAME, 1])).rowCount,
    readAgain: async () => (await db.query(`SELECT id,name FROM "User" WHERE id=$1`, [1])).rows[0],
    nested: async () =>
      nestFlatRows(
        (
          await db.query<FlatRow>(
            `SELECT c.id "cId", c.name "cName", u.id "uId", u.name "uName"
             FROM "Company" c LEFT JOIN "User" u ON u."companyId" = c.id
             WHERE c.id <= $1 ORDER BY c.id`,
            [NESTED_LIMIT],
          )
        ).rows,
      ),
    delete: async () => (await db.query(`DELETE FROM "User" WHERE id=$1`, [1])).rowCount,
    readEmpty: async () => (await db.query(`SELECT id FROM "User" WHERE id=$1`, [1])).rows[0],
  };
}
