import { bunSql } from './bun-sql/tool';
import { drizzle } from './drizzle/tool';
import { mikroOrm } from './mikro-orm/tool';
import { prisma } from './prisma/tool';
import { rawPg } from './raw-pg/tool';
import { sequelize } from './sequelize/tool';
import { type Driver, DRIVERS, type Orm, type Tool } from './tool';
import { typeorm } from './typeorm/tool';
import { uql } from './uql/tool';

const TOOLS: readonly Tool[] = [rawPg, bunSql, uql, sequelize, typeorm, mikroOrm, drizzle, prisma];

/** One row of the timing tables: a tool on a driver. */
export type Entry = { name: string; tool: Tool; driver: Driver; open: NonNullable<Tool['open'][Driver]> };

/** The driver is named only where a tool has a second one. */
const nameOf = (tool: Tool, driver: Driver) =>
  driver === 'pg' || !tool.open.pg ? tool.name : `${tool.name} (${driver})`;

export const ENTRIES: readonly Entry[] = TOOLS.flatMap((tool) =>
  DRIVERS.flatMap((driver) => {
    const open = tool.open[driver];
    return open ? [{ name: nameOf(tool, driver), tool, driver, open }] : [];
  }),
);

/** Alphabetical: the probe tables are not a ranking, and any other order reads as one. */
export const ORMS: readonly Orm[] = TOOLS.filter((tool): tool is Orm => tool.orm !== undefined).sort((a, b) =>
  a.name.localeCompare(b.name),
);

export function entryNamed(name: string): Entry {
  const entry = ENTRIES.find((candidate) => candidate.name === name);
  if (!entry) {
    throw new TypeError(`no entry is named '${name}'`);
  }
  return entry;
}

/** Each entry is measured against its own driver's floor, so a faster driver is never counted as the tool's doing. */
export function floorOf({ driver }: Entry): Entry {
  const floor = ENTRIES.find((entry) => !entry.tool.orm && entry.driver === driver);
  if (!floor) {
    throw new TypeError(`${driver} has no floor`);
  }
  return floor;
}
