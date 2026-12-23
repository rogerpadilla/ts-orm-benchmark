import {
  type CreationOptional,
  DataTypes,
  type InferAttributes,
  type InferCreationAttributes,
  Model,
  type NonAttribute,
  type Sequelize,
} from 'sequelize';

export class SqCompany extends Model<InferAttributes<SqCompany>, InferCreationAttributes<SqCompany>> {
  declare id: CreationOptional<number>;
  declare name: string;
  declare users?: NonAttribute<SqUser[]>;
}

export class SqUser extends Model<InferAttributes<SqUser>, InferCreationAttributes<SqUser>> {
  declare id: CreationOptional<number>;
  declare name: string;
  declare email: string;
  declare companyId: CreationOptional<number | null>;
  declare createdAt: CreationOptional<number | null>;
}

/** `init` binds a class to one connection, so the two above are singletons bound by whoever calls this. */
export function defineSequelizeModels(sequelize: Sequelize) {
  SqCompany.init(
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      name: { type: DataTypes.STRING, allowNull: false },
    },
    { sequelize, timestamps: false, tableName: 'Company', freezeTableName: true },
  );
  SqUser.init(
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      name: { type: DataTypes.STRING, allowNull: false },
      email: { type: DataTypes.STRING, allowNull: false },
      companyId: DataTypes.INTEGER,
      createdAt: DataTypes.INTEGER,
    },
    { sequelize, timestamps: false, tableName: 'User', freezeTableName: true },
  );
  SqUser.belongsTo(SqCompany, { foreignKey: 'companyId', as: 'company' });
  SqCompany.hasMany(SqUser, { foreignKey: 'companyId', as: 'users' });
  return { SqCompany, SqUser };
}
