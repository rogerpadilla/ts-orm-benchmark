/** The report's blocks as Markdown: every table, and the sentences that carry a figure. */

import { ENTRIES, type Entry, ORMS } from '../tools';
import { type Step, STEPS } from '../tools/lifecycle';
import type { Tool } from '../tools/tool';
import type { RenameVerdict } from './catalogue';
import type { Runtime } from './meters';
import { readSource } from './project';
import { competitorsOf, mainRows, type Row } from './rank';
import type { Results, Verdict } from './results';
import { sampleOf } from './samples';
import { places } from './stats';

/** The steps where how much data is bound and hydrated decides the number. The rest run and assert, unpublished. */
export const PUBLISHED_STEPS = {
  insert: 'INSERT 10 rows, returning ids',
  read: 'SELECT with WHERE, SORT, LIMIT 200',
  nested: 'SELECT 50 parents with their children',
} as const satisfies Partial<Record<Step, string>>;

const SAMPLE_STEP = 'nested';

const RUNTIME_LABELS: Record<Runtime, string> = { bun: 'Bun', node: 'Node' };

const link = ({ name, url }: Tool, label = name) => `[${label}](${url})`;
const linkEntry = ({ name, tool }: Entry) => link(tool, name);
const bold = (text: string | number, leading: boolean) => (leading ? `**${text}**` : `${text}`);

const table = (header: readonly string[], rows: readonly (readonly (string | number)[])[]) =>
  [header, header.map(() => '---'), ...rows].map((cells) => `| ${cells.join(' | ')} |`).join('\n');

const month = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export function whereOf({ postgres, machine, runtimes, measured }: Results['timing' | 'memory']): string {
  const versions = Object.entries(runtimes).map(
    ([runtime, version]) => `${RUNTIME_LABELS[runtime as Runtime]} ${version}`,
  );
  return [postgres, ...versions, machine.cpu, month(measured)].join(', ');
}

type TimingRow = Row<Results['timing']['rows'][number]>;

export function ranking(rows: readonly TimingRow[]): string {
  const competitors = competitorsOf(rows);
  const placed = places(competitors.map(({ adds }) => adds));
  return table(
    ['#', 'Entry', 'Adds µs', 'Total µs'],
    [
      ...rows.filter(({ isFloor }) => isFloor).map(({ entry, total }) => ['ref', `_${entry.name}_`, 'floor', total]),
      ...competitors.map(({ entry, adds, total }, i) => [
        placed[i],
        bold(entry.name, placed[i] === 1),
        `+${adds.value} ± ${adds.margin}`,
        total,
      ]),
    ],
  );
}

/** Computed, so the sentence carrying the numbers cannot drift from the table. */
export function headline(rows: readonly TimingRow[]): string {
  const competitors = competitorsOf(rows);
  const [least] = competitors;
  const most = competitors[competitors.length - 1];
  const totals = competitors.map(({ total }) => total);
  return (
    `What the ORM itself adds spans ${(most.adds.value / least.adds.value).toFixed(1)}x: ${least.adds.value}µs for ` +
    `${least.entry.name}, ${most.adds.value}µs for ${most.entry.name}. Totals span only ` +
    `${(Math.max(...totals) / Math.min(...totals)).toFixed(1)}x, because every entry pays the same database cost.`
  );
}

type StepRow = Row<{ steps: Record<Step, number>; total: number }>;

/** A row per entry, a column per published step, the lowest of each in bold. Floors are the reference. */
export function stepTable(rows: readonly StepRow[], unit: string): string {
  const steps = Object.keys(PUBLISHED_STEPS) as (keyof typeof PUBLISHED_STEPS)[];
  const lowest = (of: (row: StepRow) => number) => Math.min(...competitorsOf(rows).map(of));
  const cell = (row: StepRow, of: (row: StepRow) => number) => bold(of(row), !row.isFloor && of(row) === lowest(of));
  return table(
    [`Entry (${unit})`, ...steps, `Total, ${STEPS.length} steps`, 'Adds'],
    rows.map((row) => [
      row.isFloor ? `_${linkEntry(row.entry)}_` : linkEntry(row.entry),
      ...steps.map((step) => cell(row, ({ steps: of }) => of[step])),
      cell(row, ({ total }) => total),
      row.isFloor ? 'floor' : bold(`+${row.adds.value}`, row.adds.value === lowest(({ adds }) => adds.value)),
    ]),
  );
}

/** The entries every runtime loads, a median and a tail each: one is the common case, the other the worst you ship. */
export function runtimeTable(timing: Results['timing']): string {
  const { rows, runtimes } = timing;
  const names = Object.keys(runtimes) as Runtime[];
  const onEach = ({ name }: Entry) =>
    names.flatMap((runtime) => rows.filter((row) => row.entry === name && row.runtime === runtime));
  const portable = mainRows(timing).filter(({ entry }) => entry.driver === 'pg');
  return table(
    ['Entry (µs)', ...names.flatMap((runtime) => [`${RUNTIME_LABELS[runtime]} p50`, `${RUNTIME_LABELS[runtime]} p99`])],
    portable.map(({ entry }) => {
      const measured = onEach(entry);
      const best = (of: 'total' | 'p99') => Math.min(...measured.map((row) => row[of]));
      return [
        linkEntry(entry),
        ...measured.flatMap((row) => [
          bold(row.total, row.total === best('total')),
          bold(row.p99, row.p99 === best('p99')),
        ]),
      ];
    }),
  );
}

/** Each tool's own code for one step, floors first and then alphabetically: these are queries, not results. */
export function samples(): string {
  const tools = [...new Set(ENTRIES.map(({ tool }) => tool))].sort(
    (a, b) => Number(Boolean(a.orm)) - Number(Boolean(b.orm)) || a.name.localeCompare(b.name),
  );
  const shown = tools.map((tool) => {
    const names = ENTRIES.filter((entry) => entry.tool === tool).map(({ name }) => name);
    return `// ${names.join(', ')}\n${sampleOf(readSource(`tools/${tool.dir}/flow.ts`), SAMPLE_STEP)}`;
  });
  return `\`\`\`ts\n${shown.join('\n\n')}\n\`\`\``;
}

const TYPE_MARKS: Record<Verdict, string> = { caught: '✅', missed: '❌', 'n/a': '-' };

const linkScored = (name: string) => {
  const tool = ORMS.find((orm) => orm.name === name || name in orm.orm.definitions);
  return tool ? link(tool, name) : name;
};

export function typeTable({ probes, entries }: Results['queries'], instantiations?: Record<string, number>): string {
  const columns = Object.entries(entries).map(([name, verdicts]) => ({
    name,
    verdicts,
    caught: verdicts.filter((verdict) => verdict === 'caught').length,
    scored: verdicts.filter((verdict) => verdict !== 'n/a').length,
  }));
  const fewest = Math.min(...columns.map(({ caught, scored }) => scored - caught));
  const cheapest = Math.min(...Object.values(instantiations ?? {}));
  const cost = (name: string) => {
    const count = instantiations?.[name];
    return count === undefined ? '-' : bold(count.toLocaleString('en-US'), count === cheapest);
  };
  return table(
    ['Mistake', ...columns.map(({ name }) => linkScored(name))],
    [
      ...probes.map(({ what }, i) => [what, ...columns.map(({ verdicts }) => TYPE_MARKS[verdicts[i]])]),
      [
        '**Caught**',
        ...columns.map(({ caught, scored }) => bold(`${caught} of ${scored}`, scored - caught === fewest)),
      ],
      ...(instantiations ? [['**Instantiations** to check the model', ...columns.map(({ name }) => cost(name))]] : []),
    ],
  );
}

const RENAME_MARKS: Record<RenameVerdict, string> = { followed: '✅', flagged: '⚠️', silent: '❌', 'n/a': '-' };

const RENAME_TOTALS = {
  followed: 'Followed',
  flagged: 'Flagged by the compiler',
  silent: 'Silently left behind',
} as const satisfies Partial<Record<RenameVerdict, string>>;

export function renameTable({ groups, probes, entries }: Results['renames']): string {
  const columns = Object.values(entries);
  return table(
    ['Mention', ...Object.keys(entries).map(linkScored)],
    [
      ...Object.entries(groups).flatMap(([group, label]) => [
        [`**${label}**`, ...columns.map(() => '')],
        ...probes.flatMap((probe, i) =>
          probe.group === group ? [[probe.what, ...columns.map((mentions) => RENAME_MARKS[mentions[i].verdict])]] : [],
        ),
      ]),
      ...Object.entries(RENAME_TOTALS).map(([verdict, label]) => [
        `**${label}**`,
        ...columns.map((mentions) => mentions.filter((mention) => mention.verdict === verdict).length),
      ]),
    ],
  );
}

export function versionsLine(versions: Record<string, string>): string {
  const named = Object.entries(versions).map(([name, version]) => `${linkScored(name)} ${version}`);
  return `_Versions: ${named.join(' · ')}._`;
}
