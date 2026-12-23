import type { PostgresClient } from '@prisma/orm-postgres/runtime';
import type { Contract } from './contract';

declare const prisma: PostgresClient<Contract>;

const { Company, User } = prisma.orm.public;

// Misspelled column in the projection | emial -> email
await User.select('id', 'emial').all();

// Misspelled column in the filter | createdat -> createdAt
await User.select('id')
  .where((user) => user.createdat.gt(0))
  .all();

// String value against a numeric column | 'one' -> 1
await User.select('id').where({ createdAt: 'one' }).all();

// Text operator against a numeric column | like('abc') -> gt(1)
await User.select('id')
  .where((user) => user.createdAt.like('abc'))
  .all();

// Misspelled column in the sort | idd -> id
await User.select('id')
  .orderBy((user) => user.idd.asc())
  .all();

// Sum over a text column | name -> id
await User.aggregate((user) => ({ total: user.sum('name') }));

// Misspelled column inside a loaded relation | nmae -> name
await Company.select('id')
  .include('users', (users) => users.select('nmae'))
  .all();

// Misspelled column in inserted data | emails -> email
await User.select('id').createAll([
  { name: 'New User', emails: 'new@example.com' },
]);

// Required column left out of inserted data | 'New User' } -> 'New User', email: 'new@example.com' }
await User.select('id').createAll([{ name: 'New User' }]);

// Number written into a text column | 42 -> 'Updated Name'
await User.where({ id: 1 }).updateAndCount({ name: 42 });

// Reading a column the projection left out | user.email -> user.name
const [user] = await User.select('id', 'name').all();
export const unselected = user.email;

// Reading a misspelled column off a loaded relation | .nmae -> .name
const [company] = await Company.select('id')
  .include('users', (users) => users.select('id', 'name'))
  .all();
export const nested = company.users[0].nmae;
