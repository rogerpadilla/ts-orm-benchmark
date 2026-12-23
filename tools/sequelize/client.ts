import { Sequelize } from 'sequelize';
import type { Session } from '../lifecycle';
import { flowOf } from './flow';
import { defineSequelizeModels } from './schema';

export async function openPg(url: string): Promise<Session> {
  const sequelize = new Sequelize(url, { logging: false, dialect: 'postgres', pool: { max: 1 } });
  const { SqCompany, SqUser } = defineSequelizeModels(sequelize);
  return { flow: flowOf(SqCompany, SqUser), close: () => sequelize.close() };
}
