import { Op } from 'sequelize';
import { type Flow, NESTED_LIMIT, NEW_USERS, READ_LIMIT, UPDATE_NAME } from '../lifecycle';
import type { SqCompany as Company, SqUser as User } from './schema';

export function flowOf(SqCompany: typeof Company, SqUser: typeof User): Flow {
  return {
    insert: () => SqUser.bulkCreate(NEW_USERS),
    read: () =>
      SqUser.findAll({
        attributes: ['id', 'name', 'email', 'companyId', 'createdAt'],
        where: { companyId: { [Op.gt]: 0 } },
        order: [['id', 'ASC']],
        limit: READ_LIMIT,
      }),
    update: async () => (await SqUser.update({ name: UPDATE_NAME }, { where: { id: 1 } }))[0],
    readAgain: () => SqUser.findByPk(1, { attributes: ['id', 'name'] }),
    nested: () =>
      SqCompany.findAll({
        attributes: ['id', 'name'],
        include: [{ model: SqUser, as: 'users', attributes: ['id', 'name'] }],
        where: { id: { [Op.lte]: NESTED_LIMIT } },
        order: [['id', 'ASC']],
      }),
    delete: () => SqUser.destroy({ where: { id: 1 } }),
    readEmpty: () => SqUser.findByPk(1, { attributes: ['id'] }),
  };
}
