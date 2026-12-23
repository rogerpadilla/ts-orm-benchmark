import type { SqlQuerierPool } from 'uql-orm';
import { type Flow, NESTED_LIMIT, NEW_USERS, READ_LIMIT, UPDATE_NAME } from '../lifecycle';
import { Company, User } from './schema';

export function flowOf(q: SqlQuerierPool): Flow {
  return {
    insert: () => q.insertMany(User, NEW_USERS),
    read: () =>
      q.findMany(User, {
        $select: { id: true, name: true, email: true, companyId: true, createdAt: true },
        $where: { companyId: { $gt: 0 } },
        $sort: { id: 1 },
        $limit: READ_LIMIT,
      }),
    update: () => q.updateOneById(User, 1, { name: UPDATE_NAME }),
    readAgain: () => q.findOneById(User, 1, { $select: { id: true, name: true } }),
    nested: () =>
      q.findMany(Company, {
        $select: { id: true, name: true },
        $populate: { users: { $select: { id: true, name: true } } },
        $where: { id: { $lte: NESTED_LIMIT } },
        $sort: { id: 1 },
      }),
    delete: () => q.deleteOneById(User, 1),
    readEmpty: () => q.findOneById(User, 1, { $select: { id: true } }),
  };
}
