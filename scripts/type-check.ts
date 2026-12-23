/**
 * Counts each mistake in the tools' queries and definitions as caught when the copy of its file where it is the only
 * one is refused. The mistakes are `scripts/catalogue.ts`; README, "Type safety".
 */

import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { ORMS } from '../tools';
import { DEFINITION_PROBES, type Probe, QUERY_PROBES, SHARED_FIXES } from './catalogue';
import { instantiations } from './compiler';
import { type Copy, inCatalogueOrder, type Mark, marksIn, projectOf, withCopies } from './probes';
import { readSource, root } from './project';
import { publish, type Verdict } from './results';

/** A file of mistakes, by the name its table column has. */
type Subject = { entry: string; path: string };

type Marked = Subject & { source: string; marks: Mark[] };

/** `// <what> | <mistake> -> <correction>`: how to undo the mistake a marker owns. */
function fixOf({ id, what, file, note }: Mark): { mistake: string; correction: string } {
  const [mistake, correction] = note?.split(' -> ') ?? [];
  if (!mistake || !correction) {
    throw new TypeError(`${file}: '${what}' has to say '<mistake> -> <correction>'`);
  }
  const shared = SHARED_FIXES[id];
  if (shared && shared !== note) {
    throw new TypeError(`${file} corrects '${what}' as '${note}', where every file writes '${shared}'`);
  }
  return { mistake, correction };
}

/** The file with every mistake but `kept` corrected, each on the first line it owns that holds it. */
function correct({ source, marks }: Marked, kept?: Mark): string {
  const lines = source.split('\n');
  for (const mark of marks.filter((candidate) => candidate !== kept && !candidate.na)) {
    const { mistake, correction } = fixOf(mark);
    const at = lines.findIndex((line, i) => i >= mark.from && i <= mark.to && line.includes(mistake));
    if (at < 0) {
      throw new TypeError(`${mark.file}: '${mark.what}' owns no '${mistake}'`);
    }
    lines[at] = lines[at].replace(mistake, correction);
  }
  return lines.join('\n');
}

/** Beside the original, so its relative imports resolve. */
const copyPath = ({ path }: Subject, id: string) => path.replace(/(\.\w+)$/, `.${id}.probe$1`);

function check(subjects: readonly Subject[], probes: readonly Probe[]) {
  const files = subjects.map((subject): Marked => {
    const source = readSource(subject.path);
    return { ...subject, source, marks: inCatalogueOrder(marksIn(source, subject.path, probes), probes, subject.path) };
  });
  const controls = files.map((file): Copy => ({ path: copyPath(file, 'control'), text: correct(file) }));
  const copies = files.flatMap((file) =>
    file.marks.filter(({ na }) => !na).map((mark) => ({ path: copyPath(file, mark.id), text: correct(file, mark) })),
  );

  const entries = withCopies(controls, copies, (errorsIn) =>
    Object.fromEntries(
      files.map((file) => [
        file.entry,
        file.marks.map(({ id, na }): Verdict => {
          if (na) {
            return 'n/a';
          }
          return errorsIn(copyPath(file, id)).length ? 'caught' : 'missed';
        }),
      ]),
    ),
  );
  for (const [entry, verdicts] of Object.entries(entries)) {
    const count = (verdict: Verdict) => verdicts.filter((v) => v === verdict).length;
    console.log(`${entry.padEnd(17)} caught ${count('caught')}, missed ${count('missed')}, n/a ${count('n/a')}`);
  }
  return { files, entries };
}

/**
 * Each TypeScript model's own type cost: its corrected copy, less a file holding only its imports, so what is left
 * is checking the definitions rather than loading the library's declarations.
 */
function weigh(files: readonly Marked[]): Record<string, number> {
  const typescript = files.filter(({ path }) => path.endsWith('.ts'));
  return Object.fromEntries(
    typescript.map((file) => {
      const model = { path: copyPath(file, 'model'), text: correct(file) };
      const imports = {
        path: copyPath(file, 'imports'),
        text: `${(model.text.match(/^import[\s\S]*?;$/gm) ?? []).join('\n')}\n`,
      };
      const cost = withCopies([model, imports], [], () => {
        const project = projectOf(file.path);
        return instantiations(project, model.path) - instantiations(project, imports.path);
      });
      return [file.entry, cost];
    }),
  );
}

/** What a tool's queries compile against, which a reader needs to compile them too. */
const contextOf = (dir: string) =>
  ['schema.ts', 'contract.prisma']
    .map((file) => `tools/${dir}/${file}`)
    .filter((path) => existsSync(resolve(root, path)));

const stems = Object.fromEntries(ORMS.map(({ name, dir }) => [name, dir]));

console.log('queries');
const queries = check(
  ORMS.map(({ name, dir }) => ({ entry: name, path: `tools/${dir}/queries.ts` })),
  QUERY_PROBES,
);
console.log('\ndefinitions');
const definitions = check(
  ORMS.flatMap(({ dir, orm }) =>
    Object.entries(orm.definitions).map(([entry, file]) => ({ entry, path: `tools/${dir}/${file}` })),
  ),
  DEFINITION_PROBES,
);

publish('queries', {
  probes: QUERY_PROBES,
  stems,
  files: [...queries.files.map(({ path }) => path), ...ORMS.flatMap(({ dir }) => contextOf(dir))],
  entries: queries.entries,
});
publish('definitions', {
  probes: DEFINITION_PROBES,
  stems,
  files: definitions.files.map(({ path }) => path),
  entries: definitions.entries,
  instantiations: weigh(definitions.files),
});
