import { defineEntity, p as mikroP } from '@mikro-orm/core';

/**
 * `defineEntity` is what `@mikro-orm/core` itself exports: 7.x moved `@Entity`, `@Property` and the rest
 * into a separate `@mikro-orm/decorators` package, which this benchmark does not install.
 */

export const MikroCompanySchema = defineEntity({
  name: 'Company',
  properties: {
    id: mikroP.integer().primary(),
    name: mikroP.string(),
    users: () => mikroP.oneToMany(MikroUserSchema).mappedBy('company'),
  },
});

/**
 * No scalar `companyId` here, unlike every other entry: MikroORM refuses two persisted properties on one
 * column, and the `company` relation owns it. So MikroORM queries say `company` where the others say
 * `companyId`, which compiles to the identical `"u0"."companyId"` either way. `persist(false)` was tried
 * first and rejected: it makes `select(['companyId'])` silently omit the column.
 */
export const MikroUserSchema = defineEntity({
  name: 'User',
  properties: {
    id: mikroP.integer().primary(),
    name: mikroP.string(),
    email: mikroP.string(),
    createdAt: mikroP.integer().nullable(),
    company: () => mikroP.manyToOne(MikroCompanySchema).joinColumn('companyId').nullable(),
  },
});

class MikroCompanyEntity extends MikroCompanySchema.class {}
MikroCompanySchema.setClass(MikroCompanyEntity);
class MikroUserEntity extends MikroUserSchema.class {}
MikroUserSchema.setClass(MikroUserEntity);
