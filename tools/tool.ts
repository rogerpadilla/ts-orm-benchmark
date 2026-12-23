import type { Session } from './lifecycle';

/** The clients an entry can reach PostgreSQL through. Each has a hand-written floor of its own. */
export const DRIVERS = ['pg', 'bunSql'] as const;

export type Driver = (typeof DRIVERS)[number];

/**
 * One tool, everything about it in `tools/<dir>/`. `open` imports its client on demand, so a process measuring one
 * entry loads no other tool, and reading the metadata loads none.
 */
export type Tool = {
  dir: string;
  name: string;
  url: string;
  color: string;
  logo: string;
  open: Partial<Record<Driver, (url: string) => Promise<Session>>>;
  /** What only an ORM has: a floor is hand-written driver code, with nothing to version or to probe. */
  orm?: {
    pkg: string;
    /** Each definition file it is scored on, by the name the table gives it. */
    definitions: Record<string, string>;
  };
};

export type Orm = Tool & Required<Pick<Tool, 'orm'>>;
