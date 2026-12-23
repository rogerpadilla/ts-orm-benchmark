/** The two compilers that decide a mark, TypeScript's and Prisma's for its contract, and how their errors are read. */

import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { root } from './project';

/** The compiler this repo builds with, and only that one, so a mark is what a reader's own editor would say. */
export const TSC = resolve(root, 'node_modules/typescript/bin/tsc');

export const PRISMA = resolve(root, 'node_modules/.bin/prisma');

/** One error, by its absolute file and 1-based line. */
export type Diagnostic = { file: string; line: number; text: string };

/** `path(line,col): error TSxxxx: message`, with `--pretty false`. */
const DIAGNOSTIC = /^(.+?)\((\d+),\d+\): error (TS\d+: .*)$/;

function run(command: string, args: string[], env = process.env) {
  const { status, stdout, stderr } = spawnSync(command, args, { cwd: root, encoding: 'utf8', env });
  return { status, stdout, output: `${stdout}${stderr}` };
}

/** Compiles `files` alone, all paths from the root, with the options of the `tsconfig.json` in `project`. */
function tsc(project: string, files: readonly string[], ...flags: string[]) {
  const config = resolve(root, project, 'tsconfig.probe.json');
  const compiled = files.map((file) => resolve(root, file));
  writeFileSync(config, JSON.stringify({ extends: './tsconfig.json', include: [], files: compiled }));
  try {
    return run(process.execPath, [TSC, '-p', config, '--pretty', 'false', ...flags]);
  } finally {
    rmSync(config, { force: true });
  }
}

export function compile(project: string, files: readonly string[]): Diagnostic[] {
  const { status, output } = tsc(project, files);
  const diagnostics = output.split('\n').flatMap((line) => {
    const match = DIAGNOSTIC.exec(line);
    return match ? [{ file: resolve(root, match[1]), line: Number(match[2]), text: match[3] }] : [];
  });
  if (status !== 0 && !diagnostics.length) {
    throw new Error(`tsc failed in ${project} without naming a line:\n${output}`);
  }
  return diagnostics;
}

/** What the checker instantiates compiling `file`: a type cost that is deterministic, where check time is not. */
export function instantiations(project: string, file: string): number {
  const { output } = tsc(project, [file], '--extendedDiagnostics');
  const counted = /^Instantiations:\s+(\d+)/m.exec(output);
  if (!counted) {
    throw new Error(`tsc reported no instantiations for ${file}:\n${output}`);
  }
  return Number(counted[1]);
}

/** What `prisma contract emit --json` prints that this reads: each finding in the contract, by its line. */
type EmitReport = {
  ok: boolean;
  error?: { summary: string; meta?: { diagnostics?: { message: string; span: { start: { line: number } } }[] } };
};

/** Each error in a contract, by its line. `keep` leaves what it emits beside it, for queries to compile against. */
export function emitContract(path: string, { keep = false } = {}): Diagnostic[] {
  const contract = resolve(root, path);
  const output = keep ? dirname(contract) : mkdtempSync(join(tmpdir(), 'prisma-contract-'));
  try {
    const { stdout, output: printed } = run(PRISMA, ['contract', 'emit', '--json', '--output-path', output], {
      ...process.env,
      PRISMA_CONTRACT: contract,
    });
    const { ok, error }: EmitReport = JSON.parse(stdout);
    const errors = (error?.meta?.diagnostics ?? []).map(({ message, span }) => ({
      file: contract,
      line: span.start.line,
      text: message,
    }));
    if (!ok && !errors.length) {
      throw new Error(`prisma contract emit failed without naming a line:\n${printed}`);
    }
    return errors;
  } finally {
    if (!keep) {
      rmSync(output, { recursive: true, force: true });
    }
  }
}
