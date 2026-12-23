import { relations } from 'drizzle-orm';
import { integer, pgTable, serial, text } from 'drizzle-orm/pg-core';

const drizzleCompanies = pgTable('Company', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
});

export const drizzleUsers = pgTable('User', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  companyId: integer('companyId'),
  createdAt: integer('createdAt'),
});

/** Drizzle's `db.query.*.findMany({ with })` only exists when these are passed to `drizzle()`. */
const drizzleCompaniesRelations = relations(drizzleCompanies, ({ many }) => ({
  users: many(drizzleUsers),
}));

const drizzleUsersRelations = relations(drizzleUsers, ({ one }) => ({
  company: one(drizzleCompanies, { fields: [drizzleUsers.companyId], references: [drizzleCompanies.id] }),
}));

export const drizzleSchema = {
  Company: drizzleCompanies,
  User: drizzleUsers,
  drizzleCompaniesRelations,
  drizzleUsersRelations,
};
