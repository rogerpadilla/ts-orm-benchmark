import type { PostgresClient } from '@prisma/orm-postgres/runtime';
import { type Flow, NESTED_LIMIT, NEW_USERS, READ_LIMIT, UPDATE_NAME } from '../lifecycle';
import type { Contract } from './contract';

export function flowOf({ orm }: PostgresClient<Contract>): Flow {
  const { Company, User } = orm.public;
  return {
    insert: async () => User.select('id').createAll(NEW_USERS),
    read: async () =>
      User.select('id', 'name', 'email', 'companyId', 'createdAt')
        .where((user) => user.companyId.gt(0))
        .orderBy((user) => user.id.asc())
        .limit(READ_LIMIT)
        .all(),
    update: () => User.where({ id: 1 }).updateAndCount({ name: UPDATE_NAME }),
    readAgain: () => User.select('id', 'name').first({ id: 1 }),
    nested: async () =>
      Company.select('id', 'name')
        .include('users', (users) => users.select('id', 'name'))
        .where((company) => company.id.lte(NESTED_LIMIT))
        .orderBy((company) => company.id.asc())
        .all(),
    delete: () => User.where({ id: 1 }).deleteAndCount(),
    readEmpty: () => User.select('id').first({ id: 1 }),
  };
}
