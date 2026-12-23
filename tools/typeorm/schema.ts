import { EntitySchema } from 'typeorm';

/**
 * `EntitySchema`, because TypeORM's decorators are still the legacy kind and need `experimentalDecorators`,
 * which UQL's standard ones cannot share a project with. Compiled with the flag, they scored the same.
 */

/** `EntitySchema` derives its allowed keys from this, so relations need it stated. */
type TypeORMCompany = { id: number; name: string; users?: TypeORMUser[] };
type TypeORMUser = {
  id: number;
  name: string;
  email: string;
  companyId: number | null;
  createdAt: number | null;
  company?: TypeORMCompany;
};

export const TypeORMCompanySchema = new EntitySchema<TypeORMCompany>({
  name: 'Company',
  tableName: 'Company',
  columns: {
    id: { type: Number, primary: true, generated: true },
    name: { type: String },
  },
  relations: {
    users: { type: 'one-to-many', target: 'User', inverseSide: 'company' },
  },
});

export const TypeORMUserSchema = new EntitySchema<TypeORMUser>({
  name: 'User',
  tableName: 'User',
  columns: {
    id: { type: Number, primary: true, generated: true },
    name: { type: String },
    email: { type: String },
    companyId: { type: Number, nullable: true },
    createdAt: { type: Number, nullable: true },
  },
  relations: {
    company: { type: 'many-to-one', target: 'Company', joinColumn: { name: 'companyId' } },
  },
});
