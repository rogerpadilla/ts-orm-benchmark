import { type DataSource, LessThanOrEqual, MoreThan } from 'typeorm';
import { type Flow, NESTED_LIMIT, NEW_USERS, READ_LIMIT, UPDATE_NAME } from '../lifecycle';
import { TypeORMCompanySchema, TypeORMUserSchema } from './schema';

export function flowOf(ds: DataSource): Flow {
  const repo = ds.getRepository(TypeORMUserSchema);
  const companies = ds.getRepository(TypeORMCompanySchema);
  return {
    insert: async () => (await repo.insert(NEW_USERS)).identifiers,
    read: () =>
      repo.find({
        select: { id: true, name: true, email: true, companyId: true, createdAt: true },
        where: { companyId: MoreThan(0) },
        order: { id: 'ASC' },
        take: READ_LIMIT,
      }),
    update: async () => (await repo.update({ id: 1 }, { name: UPDATE_NAME })).affected,
    readAgain: () => repo.findOne({ select: { id: true, name: true }, where: { id: 1 } }),
    nested: () =>
      companies.find({
        select: { id: true, name: true, users: { id: true, name: true } },
        relations: { users: true },
        where: { id: LessThanOrEqual(NESTED_LIMIT) },
        order: { id: 'ASC' },
      }),
    delete: async () => (await repo.delete({ id: 1 })).affected,
    readEmpty: () => repo.findOne({ select: { id: true }, where: { id: 1 } }),
  };
}
