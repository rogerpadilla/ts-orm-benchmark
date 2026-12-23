import type { SqlQuerierPool } from 'uql-orm';
import { Company, User } from './schema';

declare const uql: SqlQuerierPool;

// Misspelled column in the projection | emial -> email
await uql.findMany(User, { $select: { id: true, emial: true } });

// Misspelled column in the filter | createdat -> createdAt
await uql.findMany(User, {
  $select: { id: true },
  $where: { createdat: { $gt: 0 } },
});

// String value against a numeric column | 'one' -> 1
await uql.findMany(User, {
  $select: { id: true },
  $where: { createdAt: 'one' },
});

// Text operator against a numeric column | $like: 'abc' -> $gt: 1
await uql.findMany(User, {
  $select: { id: true },
  $where: { createdAt: { $like: 'abc' } },
});

// Misspelled column in the sort | idd -> id
await uql.findMany(User, { $select: { id: true }, $sort: { idd: 1 } });

// Sum over a text column | name -> id
await uql.aggregate(User, { $select: { total: { $sum: { name: true } } } });

// Misspelled column inside a loaded relation | nmae -> name
await uql.findMany(Company, {
  $select: { id: true },
  $populate: { users: { $select: { nmae: true } } },
});

// Misspelled column in inserted data | emails -> email
await uql.insertMany(User, [{ name: 'New User', emails: 'new@example.com' }]);

// Required column left out of inserted data | 'New User' } -> 'New User', email: 'new@example.com' }
await uql.insertMany(User, [{ name: 'New User' }]);

// Number written into a text column | 42 -> 'Updated Name'
await uql.updateOneById(User, 1, { name: 42 });

// Reading a column the projection left out | user.email -> user.name
const [user] = await uql.findMany(User, { $select: { id: true, name: true } });
export const unselected = user.email;

// Reading a misspelled column off a loaded relation | .nmae -> .name
const [company] = await uql.findMany(Company, {
  $select: { id: true },
  $populate: { users: { $select: { id: true, name: true } } },
});
export const nested = company.users[0].nmae;
