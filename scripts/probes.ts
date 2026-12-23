/**
 * How both checks read a probe file and put a probe to the compiler. A comment naming a probe owns the code under it;
 * each probe is then compiled in a copy of its file where nothing else is wrong, so none is credited with another's
 * error, beside a control copy where nothing is.
 */

import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import type { Probe } from './catalogue';
import { compile, type Diagnostic, emitContract } from './compiler';
import { root } from './project';

/** `// <what>`, then ` | n/a: <why>` where the tool cannot express it, or whatever else its check reads. */
const MARKER = /^\s*\/\/ (.+?)(?: \| (?:n\/a: (.+)|(.+)))?$/;

/** A marker and the code it owns, as 0-based lines, `to` inclusive; none, `to < from`, for a probe that does not apply. */
export type Mark = { id: string; what: string; file: string; from: number; to: number; na?: string; note?: string };

const indent = (line: string) => line.length - line.trimStart().length;

/** A marker owns the lines under it up to the next marker, a blank line, or a line indented less than it is. */
export function marksIn(source: string, file: string, probes: readonly Probe[]): Mark[] {
  const lines = source.split('\n');
  const found = lines.flatMap((line, at) => {
    const [, what, na, note] = MARKER.exec(line) ?? [];
    const probe = probes.find((candidate) => candidate.what === what);
    return probe ? [{ ...probe, at, na, note }] : [];
  });
  const markers = new Set(found.map(({ at }) => at));

  return found.map(({ id, what, at, na, note }) => {
    const ends = lines.findIndex(
      (line, i) => i > at && (markers.has(i) || line.trim() === '' || indent(line) < indent(lines[at])),
    );
    const to = na ? at : (ends < 0 ? lines.length : ends) - 1;
    if (!na && to === at) {
      throw new TypeError(`${file}:${at + 1}: '${what}' marks no code`);
    }
    return { id, what, file, from: at + 1, to, na, note };
  });
}

/** One tool's marks in the catalogue's order, which is the table's, each probe marked exactly once. */
export function inCatalogueOrder(marks: readonly Mark[], probes: readonly Probe[], tool: string): Mark[] {
  const ordered = probes.map(({ id }) => marks.filter((mark) => mark.id === id));
  const wrong = probes.filter((_, i) => ordered[i].length !== 1);
  if (wrong.length) {
    throw new TypeError(`${tool} has to mark each probe once, and does not: ${wrong.map((p) => p.what).join(', ')}`);
  }
  return ordered.flat();
}

/** By its path from the root. */
export type Copy = { path: string; text: string };

/** The nearest directory with a `tsconfig.json`, as an editor finds it: `.` for the root's. */
export function projectOf(path: string): string {
  const dir = dirname(path);
  return dir === '.' || existsSync(resolve(root, dir, 'tsconfig.json')) ? dir : projectOf(dir);
}

const listed = (diagnostics: readonly Diagnostic[]) =>
  diagnostics.map(({ file, line, text }) => `  ${relative(root, file)}:${line} ${text}`).join('\n');

/**
 * Compiles every copy while `read` looks at what each was refused for. A control that does not compile, or an error
 * in no copy, means the marks would be about a broken file, so either is thrown.
 */
export function withCopies<T>(
  controls: readonly Copy[],
  copies: readonly Copy[],
  read: (errorsIn: (path: string) => Diagnostic[]) => T,
  projectFor = projectOf,
): T {
  const all = [...controls, ...copies];
  const scripts = all.filter(({ path }) => path.endsWith('.ts'));
  const contracts = all.filter(({ path }) => path.endsWith('.prisma'));
  try {
    for (const { path, text } of all) {
      mkdirSync(dirname(resolve(root, path)), { recursive: true });
      writeFileSync(resolve(root, path), text);
    }

    const diagnostics = [
      ...[...new Set(scripts.map(({ path }) => projectFor(path)))].flatMap((project) =>
        compile(
          project,
          scripts.flatMap(({ path }) => (projectFor(path) === project ? [path] : [])),
        ),
      ),
      ...contracts.flatMap(({ path }) => emitContract(path)),
    ];
    const errorsIn = (path: string) => diagnostics.filter(({ file }) => file === resolve(root, path));

    const compiled = new Set(all.map(({ path }) => resolve(root, path)));
    const broken = [
      ...diagnostics.filter(({ file }) => !compiled.has(file)),
      ...controls.flatMap(({ path }) => errorsIn(path)),
    ];
    if (broken.length) {
      throw new Error(`with nothing wrong in it, every file has to compile, and these did not:\n${listed(broken)}`);
    }
    return read(errorsIn);
  } finally {
    for (const { path } of all) {
      rmSync(resolve(root, path), { force: true });
    }
  }
}
