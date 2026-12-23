/**
 * The database the benchmark runs against: its tables, the rows every entry is seeded with, and the reset that puts
 * both back before every round, so no entry ever sees another's leftovers.
 */

import pg from 'pg';

/** Its own database, never the one `DATABASE_URL` points at: the reset truncates tables. */
const BENCH_DB = 'ts_orm_bench';

const COMPANY_COUNT = 50;
const USERS_PER_COMPANY = 4;

const COMPANIES = Array.from({ length: COMPANY_COUNT }, (_, i) => ({ id: i + 1, name: `Company ${i + 1}` }));

/**
 * Sized so the flat read returns 200 rows and the nested read assembles 50 parents with 4 children each: enough that
 * hydration dominates what the driver alone costs, instead of being buried in round-trip time.
 */
const USERS = Array.from({ length: COMPANY_COUNT * USERS_PER_COMPANY }, (_, i) => ({
  id: i + 1,
  name: `User ${i + 1}`,
  email: `user${i + 1}@example.com`,
  companyId: (i % COMPANY_COUNT) + 1,
  createdAt: 1_000_000 + i,
}));

const SCHEMA = /*sql*/ `
  DROP TABLE IF EXISTS "User", "Company";
  CREATE TABLE "Company" (
    id serial PRIMARY KEY,
    name text NOT NULL
  );
  CREATE TABLE "User" (
    id serial PRIMARY KEY,
    name text NOT NULL,
    email text NOT NULL,
    "companyId" int REFERENCES "Company"(id),
    "createdAt" int
  );
  CREATE INDEX "User_companyId_idx" ON "User" ("companyId");
`;

/** Ids are written, so the sequences are moved past them for the inserts that leave theirs out. */
const RESET = /*sql*/ `
  TRUNCATE "User", "Company" RESTART IDENTITY CASCADE;
  INSERT INTO "Company" SELECT * FROM jsonb_populate_recordset(NULL::"Company", '${JSON.stringify(COMPANIES)}');
  INSERT INTO "User" SELECT * FROM jsonb_populate_recordset(NULL::"User", '${JSON.stringify(USERS)}');
  SELECT setval(pg_get_serial_sequence('"Company"', 'id'), ${COMPANIES.length});
  SELECT setval(pg_get_serial_sequence('"User"', 'id'), ${USERS.length});
`;

export const resetFixture = (admin: pg.Pool) => admin.query(RESET);

/** Creates the benchmark's database and tables. */
export async function prepareDatabase(): Promise<{ url: string; postgres: string }> {
  const server = process.env.DATABASE_URL ?? 'postgres://localhost:5432/postgres';
  const admin = new pg.Pool({ connectionString: server, max: 1 });
  const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [BENCH_DB]);
  if (exists.rowCount === 0) {
    await admin.query(`CREATE DATABASE "${BENCH_DB}"`);
  }
  const { rows } = await admin.query<{ version: string }>('SELECT version()');
  await admin.end();

  const url = new URL(server);
  url.pathname = `/${BENCH_DB}`;
  const bench = new pg.Pool({ connectionString: url.href, max: 1 });
  await bench.query(SCHEMA);
  await bench.end();

  // Without the platform tail, which the machine already says.
  return { url: url.href, postgres: rows[0].version.split(' on ')[0] };
}
