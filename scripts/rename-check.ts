/**
 * Renames each tool's model with its own language server, `tsc --lsp` or `prisma lsp`, and scores each mention the
 * catalogue lists by compiling a copy where only it is left behind. Method: README, "Rename safety".
 */

import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ORMS } from '../tools';
import type { Orm } from '../tools/tool';
import { RENAME_GROUPS, RENAME_PROBES, type RenameMention, RENAMES } from './catalogue';
import { type Diagnostic, emitContract, PRISMA, TSC } from './compiler';
import { applyEdits, type LanguageServer, offsetAt, positionAt, startLanguageServer, type TextEdit } from './lsp';
import { type Copy, inCatalogueOrder, type Mark, marksIn, projectOf, withCopies } from './probes';
import { readJson, readSource, root } from './project';
import { publish } from './results';

const isContract = (path: string) => path.endsWith('.prisma');

/** What a tool renames comes first: its contract, where it has one, and then the queries that read it. */
const filesOf = ({ dir }: Orm): string[] =>
  readdirSync(resolve(root, 'tools', dir, 'renames'))
    .filter((file) => /^[\w-]+\.(ts|prisma)$/.test(file))
    .sort((a, b) => Number(isContract(b)) - Number(isContract(a)))
    .map((file) => `tools/${dir}/renames/${file}`);

/**
 * Each member renamed from its first mention outside a comment and a string that the server agrees to rename:
 * starting inside a string could rename matching literals and leave the member alone. Every rename is asked of the
 * original text and no two members share an edit, so all of them apply at once.
 */
async function renameEdits(server: LanguageServer, path: string, text: string): Promise<TextEdit[]> {
  const uri = pathToFileURL(resolve(root, path)).href;
  server.open(uri, isContract(path) ? 'prisma' : 'typescript', text);

  const edits: TextEdit[] = [];
  for (const { from, to } of RENAMES) {
    for (const match of text.matchAll(new RegExp(`\\b${from}\\b`, 'g'))) {
      const before = text.slice(text.lastIndexOf('\n', match.index) + 1, match.index);
      if (before.trimStart().startsWith('//') || /['"`]$/.test(before)) {
        continue;
      }
      // Prisma's server also maps the field to its old column, and here the column is renamed with it.
      const found = (await server.rename(uri, positionAt(text, match.index), to)).filter(
        ({ newText }) => !newText.trimStart().startsWith('@map('),
      );
      for (const edit of found) {
        const replaced = text.slice(offsetAt(text, edit.range.start), offsetAt(text, edit.range.end));
        if (replaced !== from || edit.newText !== to) {
          throw new Error(`${path}: renaming '${from}' turned '${replaced}' into '${edit.newText}'`);
        }
      }
      if (found.length) {
        edits.push(...found);
        break;
      }
    }
  }
  return edits;
}

type Source = { path: string; text: string; marks: Mark[] };

type Renamed = Source & { edits: TextEdit[]; renamed: string };

/** A tool's files, each renamed by the server that owns its language; queries beside a contract declare no member. */
async function renameFiles(sources: readonly Source[], typescript: LanguageServer): Promise<Renamed[]> {
  const contract = sources.find(({ path }) => isContract(path));
  const server = contract
    ? await startLanguageServer(PRISMA, ['lsp', '--stdio'], pathToFileURL(root).href, {
        ...process.env,
        PRISMA_CONTRACT: resolve(root, contract.path),
      })
    : typescript;
  try {
    const renamed: Renamed[] = [];
    for (const source of sources) {
      const declares = !contract || source === contract;
      const edits = declares ? await renameEdits(server, source.path, source.text) : [];
      renamed.push({ ...source, edits, renamed: applyEdits(source.text, edits) });
    }
    return renamed;
  } finally {
    if (contract) {
      server.close();
    }
  }
}

const STALE = new RegExp(`\\b(${RENAMES.map(({ from }) => from).join('|')})\\b`, 'g');
const renamedTo = (member: string) => RENAMES.find(({ from }) => from === member)?.to ?? member;

/** `text` with the mentions `marks` own written as renamed, as if the rename had reached them. */
const settle = (text: string, marks: readonly Mark[]): string =>
  text
    .split('\n')
    .map((line, i) => (marks.some(({ from, to }) => i >= from && i <= to) ? line.replace(STALE, renamedTo) : line))
    .join('\n');

/** The mentions the rename was meant to reach and did not. */
const leftIn = ({ renamed, marks }: Renamed) => marks.filter((mark) => settle(renamed, [mark]) !== renamed);

/** Copies go to a `renamed/` beside `renames/`, where a query's import of its contract finds the renamed one. */
const copyPath = (path: string, id?: string) => {
  const moved = path.replace('/renames/', '/renamed/');
  return id ? moved.replace(/(\.\w+)$/, `.${id}$1`) : moved;
};

/** The project of the original: `renamed/` has no `tsconfig.json` of its own. */
const projectOfCopy = (path: string) => projectOf(path.replace('/renamed/', '/renames/'));

/** Emits a contract, renamed as if its rename had missed nothing, so queries are scored on their own mentions alone. */
function emitSettled(contract: Renamed): void {
  const path = copyPath(contract.path);
  mkdirSync(dirname(resolve(root, path)), { recursive: true });
  writeFileSync(resolve(root, path), settle(contract.renamed, leftIn(contract)));
  const errors = emitContract(path, { keep: true });
  if (errors.length) {
    throw new Error(`${contract.path} has to emit once renamed, and did not: ${errors[0].text}`);
  }
}

function mentionOf(file: Renamed, mark: Mark, errorsIn: (path: string) => Diagnostic[]): RenameMention {
  const where = { file: mark.file, startLine: mark.from + 1, endLine: mark.to + 1 };
  if (mark.na) {
    return { verdict: 'n/a', ...where, message: null };
  }
  if (!leftIn(file).includes(mark)) {
    return { verdict: 'followed', ...where, message: null };
  }
  const [refusal] = errorsIn(copyPath(file.path, mark.id));
  return refusal
    ? { verdict: 'flagged', ...where, message: refusal.text }
    : { verdict: 'silent', ...where, message: null };
}

/** Where each member's rename wrote its new name, as ascending offsets into the original text. */
const startsOf = ({ text, edits }: Renamed): Record<string, number[]> =>
  Object.fromEntries(
    RENAMES.map(({ from, to }): [string, number[]] => [
      from,
      edits
        .filter(({ newText }) => newText === to)
        .map(({ range }) => offsetAt(text, range.start))
        .sort((a, b) => a - b),
    ]).filter(([, starts]) => starts.length),
  );

async function main() {
  const tools = ORMS.map((tool) => ({
    name: tool.name,
    dir: tool.dir,
    sources: filesOf(tool).map((path): Source => {
      const text = readSource(path);
      return { path, text, marks: marksIn(text, path, RENAME_PROBES) };
    }),
  }));
  const originals = tools.flatMap(({ sources }) => sources);
  for (const { path } of originals.filter((source) => isContract(source.path))) {
    emitContract(path, { keep: true });
  }

  const typescript = await startLanguageServer(process.execPath, [TSC, '--lsp', '--stdio'], pathToFileURL(root).href);
  const renamed = new Map<string, Renamed[]>();
  try {
    for (const { name, sources } of tools) {
      renamed.set(name, await renameFiles(sources, typescript));
    }
  } finally {
    typescript.close();
  }

  const files = [...renamed.values()].flat();
  for (const contract of files.filter(({ path }) => isContract(path))) {
    emitSettled(contract);
  }

  const originalCopies = files.map(({ path, text }): Copy => ({ path: path.replace(/(\.\w+)$/, '.probe$1'), text }));
  const settled = files.map((file) => ({
    path: copyPath(file.path, 'settled'),
    text: settle(file.renamed, leftIn(file)),
  }));
  const copies = files.flatMap((file) => {
    const left = leftIn(file);
    return left.map((mark) => ({
      path: copyPath(file.path, mark.id),
      text: settle(
        file.renamed,
        left.filter((other) => other !== mark),
      ),
    }));
  });

  try {
    const entries = withCopies(
      [...originalCopies, ...settled],
      copies,
      (errorsIn) =>
        Object.fromEntries(
          tools.map(({ name }) => {
            const own = renamed.get(name) ?? [];
            const marks = inCatalogueOrder(
              own.flatMap((file) => file.marks),
              RENAME_PROBES,
              name,
            );
            return [
              name,
              marks.flatMap((mark) =>
                own.filter(({ path }) => path === mark.file).map((file) => mentionOf(file, mark, errorsIn)),
              ),
            ];
          }),
        ),
      projectOfCopy,
    );

    for (const [entry, mentions] of Object.entries(entries)) {
      const count = (verdict: string) => mentions.filter((mention) => mention.verdict === verdict).length;
      console.log(
        `${entry.padEnd(10)} followed ${count('followed')}, flagged ${count('flagged')}, silent ${count('silent')}, n/a ${count('n/a')}`,
      );
    }

    const projects = [...new Set(files.filter(({ path }) => !isContract(path)).map(({ path }) => projectOf(path)))];
    publish('renames', {
      renames: RENAMES,
      groups: RENAME_GROUPS,
      probes: RENAME_PROBES,
      stems: Object.fromEntries(tools.map(({ name, dir }) => [name, dir])),
      files: files.map(({ path }) => path),
      projects: Object.fromEntries(
        projects
          .filter((project) => project !== '.')
          .map((project) => [
            project,
            readJson<{ compilerOptions: Record<string, unknown> }>(resolve(root, project, 'tsconfig.json'))
              .compilerOptions,
          ]),
      ),
      edits: Object.fromEntries(files.filter(({ edits }) => edits.length).map((file) => [file.path, startsOf(file)])),
      entries,
    });
  } finally {
    for (const { dir } of tools) {
      rmSync(resolve(root, 'tools', dir, 'renamed'), { recursive: true, force: true });
    }
  }
}

await main();
