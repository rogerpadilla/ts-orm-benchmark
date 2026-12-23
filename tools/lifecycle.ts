/** What every entry does, in order, and what each step has to return: the contract each `flow.ts` is written to. */

/** A lifecycle rather than independent cases: `readAgain` means something only after `update`, `readEmpty` after `delete`. */
export const STEPS = ['insert', 'read', 'update', 'readAgain', 'nested', 'delete', 'readEmpty'] as const;

export type Step = (typeof STEPS)[number];

/** A record keyed by every step, spelled out so the compiler checks that none is missing. */
export const byStep = <T>(of: (step: Step) => T): Record<Step, T> => ({
  insert: of('insert'),
  read: of('read'),
  update: of('update'),
  readAgain: of('readAgain'),
  nested: of('nested'),
  delete: of('delete'),
  readEmpty: of('readEmpty'),
});

/** Only the call is measured, and it returns what a caller would use. */
export type Flow = Record<Step, () => Promise<unknown>>;

/** One entry connected to the benchmark database. */
export type Session = { flow: Flow; close: () => Promise<unknown> };

export const READ_LIMIT = 200;
export const NESTED_LIMIT = 50;
export const UPDATE_NAME = 'Updated Name';

/** The rows every entry inserts. Ids are left to the sequence so the insert is a real insert. */
export const NEW_USERS = Array.from({ length: 10 }, (_, i) => ({
  name: `New User ${i}`,
  email: `new${i}@example.com`,
  companyId: i + 1,
  createdAt: 2_000_000 + i,
}));

/** Declared once rather than per entry, so no entry can assert less than its peers. */
const EXPECTED_ROWS: Record<Step, number> = {
  insert: NEW_USERS.length,
  read: READ_LIMIT,
  update: 1,
  readAgain: 1,
  nested: NESTED_LIMIT,
  delete: 1,
  readEmpty: 0,
};

function expect(met: boolean, message: string) {
  if (!met) {
    throw new Error(`flow assertion failed: ${message}`);
  }
}

/** A step returns rows, one row, nothing, or an affected count: each read as how many rows it reached. */
function rowCount(returned: unknown): number {
  if (typeof returned === 'number') {
    return returned;
  }
  if (Array.isArray(returned)) {
    return returned.length;
  }
  return returned === null || returned === undefined ? 0 : 1;
}

export const isRow = (value: unknown): value is object => typeof value === 'object' && value !== null;

/** Runs after the meter stops, so reading an entry's return shape here costs it nothing. */
export function checkStep(entry: string, step: Step, returned: unknown): void {
  const rows = rowCount(returned);
  expect(rows === EXPECTED_ROWS[step], `${entry} ${step} returned ${rows} rows, expected ${EXPECTED_ROWS[step]}`);

  if (step === 'readAgain') {
    const name = isRow(returned) && 'name' in returned ? returned.name : undefined;
    expect(name === UPDATE_NAME, `${entry} readAgain saw ${JSON.stringify(name)}, expected the updated name`);
  }

  if (step === 'nested' && Array.isArray(returned)) {
    const populated = returned.every((parent) => isRow(parent) && 'users' in parent && rowCount(parent.users) > 0);
    expect(populated, `${entry} nested left a company without its users`);
  }
}

/** The flat row both floors read for the nested step, and map by hand: no ORM assembles this. */
export type FlatRow = { cId: number; cName: string; uId: number | null; uName: string | null };

export function nestFlatRows(rows: FlatRow[]) {
  const byId = new Map<number, { id: number; name: string; users: { id: number; name: string }[] }>();
  for (const row of rows) {
    let parent = byId.get(row.cId);
    if (!parent) {
      parent = { id: row.cId, name: row.cName, users: [] };
      byId.set(row.cId, parent);
    }
    if (row.uId !== null && row.uName !== null) {
      parent.users.push({ id: row.uId, name: row.uName });
    }
  }
  return [...byId.values()];
}
