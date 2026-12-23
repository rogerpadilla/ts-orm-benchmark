import type { PostgresClient } from '@prisma/orm-postgres/runtime';
import type { Contract } from './contract';

declare const prisma: PostgresClient<Contract>;

const { Company, User } = prisma.orm.public;

// Field in the projection
await User.select('id', 'emailAddress').all();

// Field in the filter
await User.where({ emailAddress: 'ada@example.com' }).all();

// Field in the sort
await User.orderBy((user) => user.emailAddress.asc()).all();

// Field inside a loaded relation
await Company.include('staff', (staff) => staff.select('emailAddress')).all();

// Relation loaded by name
await User.include('employer').all();

// Field in inserted data
await User.create({ emailAddress: 'ada@example.com' });

// Field in updated data
await User.where({ id: 1 }).updateAndCount({ emailAddress: 'ada@example.com' });

// Foreign key in a grouped count
await User.groupBy('employerId').aggregate((group) => ({
  count: group.count(),
}));

// Field read off the result
const [user] = await User.all();
export const address = user.emailAddress;

// Raw SQL in a filter
await User.where((user, { fns }) =>
  fns.raw`lower(${user.emailAddress}) = ${'ada@example.com'}`.returns(
    'pg/bool@1',
  ),
).all();
