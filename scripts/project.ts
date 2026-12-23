/** Where this repository is, what is installed in it, and how its scripts read their flags and JSON. */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ORMS } from '../tools';

export const root = resolve(import.meta.dirname, '..');

/** Reads command-line values as `--name value`; absent means the caller's default applies. */
export function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

export const flag = (name: string) => process.argv.includes(`--${name}`);

/** A file of this repository, by its path from the root. */
export const readSource = (path: string): string => readFileSync(resolve(root, path), 'utf8');

export const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;

/** Trailing newline on every file this writes, so a JSON artifact diffs like the rest of the repo. */
export const jsonText = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;

export const writeJson = (path: string, value: unknown): void => writeFileSync(path, jsonText(value));

/** What is on disk, never a hand-kept number. */
function installedVersion(pkg: string): string {
  const manifest = resolve(root, 'node_modules', pkg, 'package.json');
  if (!existsSync(manifest)) {
    throw new Error(`${pkg} is not installed`);
  }
  return readJson<{ version: string }>(manifest).version;
}

/** Everything whose version can move a result, by the name the report gives it. */
export const installedVersions = (): Record<string, string> =>
  Object.fromEntries([
    ...ORMS.map(({ name, orm }) => [name, installedVersion(orm.pkg)]),
    ['pg', installedVersion('pg')],
    ['TypeScript', installedVersion('typescript')],
  ]);
