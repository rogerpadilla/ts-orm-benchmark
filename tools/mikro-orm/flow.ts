import type { MikroORM } from '@mikro-orm/postgresql';
import { type Flow, NESTED_LIMIT, NEW_USERS, READ_LIMIT, UPDATE_NAME } from '../lifecycle';
import { MikroCompanySchema, MikroUserSchema } from './schema';

export function flowOf(orm: MikroORM): Flow {
  // A request-scoped fork per operation, as MikroORM's docs call for: https://mikro-orm.io/docs/identity-map
  const fork = () => orm.em.fork();
  const mikroNew = NEW_USERS.map(({ companyId, ...user }) => ({ ...user, company: companyId }));
  return {
    // `em.insertMany` returns only the first id, so the insert stays on the builder (see README, Method).
    insert: async () => (await fork().createQueryBuilder(MikroUserSchema).insert(mikroNew).execute()).rows,
    read: () =>
      fork().find(
        MikroUserSchema,
        { company: { $gt: 0 } },
        { fields: ['id', 'name', 'email', 'company', 'createdAt'], orderBy: { id: 'ASC' }, limit: READ_LIMIT },
      ),
    update: () => fork().nativeUpdate(MikroUserSchema, { id: 1 }, { name: UPDATE_NAME }),
    readAgain: () => fork().findOne(MikroUserSchema, 1, { fields: ['id', 'name'] }),
    nested: () =>
      fork().find(
        MikroCompanySchema,
        { id: { $lte: NESTED_LIMIT } },
        { fields: ['id', 'name', 'users.id', 'users.name'], populate: ['users'], orderBy: { id: 'ASC' } },
      ),
    delete: () => fork().nativeDelete(MikroUserSchema, { id: 1 }),
    readEmpty: () => fork().findOne(MikroUserSchema, 1, { fields: ['id'] }),
  };
}
