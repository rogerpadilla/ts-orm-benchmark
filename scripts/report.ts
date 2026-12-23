/**
 * Renders the report from `results/`: the marked blocks of README.md, and `report.json`, which holds the same blocks
 * and the chart's rows for anyone showing them elsewhere. `--check` writes nothing and fails if either is behind.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { flag, jsonText, readSource, root } from './project';
import { mainRows, rankWeights } from './rank';
import { readResults, RESULT_NAMES, type Results } from './results';
import {
  headline,
  PUBLISHED_STEPS,
  ranking,
  renameTable,
  runtimeTable,
  samples,
  stepTable,
  typeTable,
  versionsLine,
  whereOf,
} from './tables';

/** Refuses a report whose halves were measured on different versions: one line states them for all of it. */
export function sharedVersions(results: Record<string, { versions: Record<string, string> }>): Record<string, string> {
  const [[, reference], ...rest] = Object.entries(results);
  const behind = rest.flatMap(([name, { versions }]) =>
    Object.entries(reference.versions)
      .filter(([pkg, version]) => versions[pkg] !== version)
      .map(([pkg, version]) => `${name} has ${pkg} ${versions[pkg]}, not ${version}`),
  );
  if (behind.length) {
    throw new Error(`these results are not of one set of versions, so measure again: ${behind.join('; ')}`);
  }
  return reference.versions;
}

function blocksOf(results: Results): Record<string, string> {
  const { timing, memory, queries, definitions, renames } = results;
  const rows = mainRows(timing);
  const lost = Math.max(...memory.rows.map(({ discarded }) => discarded));
  const held = Math.max(0, ...memory.rows.map(({ retained }) => retained));
  return {
    env:
      `> ${whereOf(timing)}. Medians over ${timing.iterations} rounds after ${timing.warmup} warmup, in turns, one ` +
      `process per entry and runtime. ± is the 95% interval. Other programs held ${timing.machine.busyBefore} of ` +
      `${timing.machine.cores} cores.`,
    versions: versionsLine(sharedVersions(results)),
    ranking: ranking(rows),
    headline: headline(rows),
    steps: stepTable(rows, 'µs'),
    samples: samples(),
    runtimes: runtimeTable(timing),
    'memory-env':
      `> ${whereOf(memory)}. Median KB allocated per step over ${memory.iterations} rounds after ${memory.warmup} ` +
      `warmup. No entry lost more than ${Math.round(lost * 100)}% of its samples to a collection, and the most any ` +
      `heap had grown after another ${memory.iterations} rounds, collected, was ${held}KB.`,
    memory: stepTable(rankWeights(memory.rows), 'KB'),
    'type-safety': typeTable(queries),
    'definition-safety': typeTable(definitions, definitions.instantiations),
    'rename-safety': renameTable(renames),
  };
}

/** What `chart.html` draws, already ranked, so it knows nothing of floors or drivers. */
const chartOf = ({ timing }: Results) => ({
  env: whereOf(timing),
  steps: PUBLISHED_STEPS,
  rows: mainRows(timing).map(({ entry: { name, tool, driver }, isFloor, steps, total, adds }) => ({
    name,
    driver,
    url: tool.url,
    color: tool.color,
    logo: tool.logo,
    isFloor,
    steps,
    total,
    adds: adds.value,
  })),
});

/** Rewrites the region between `<!-- bench:key -->` and `<!-- /bench:key -->`. */
export function replaceMarked(markdown: string, key: string, body: string): string {
  const open = `<!-- bench:${key} -->`;
  const start = markdown.indexOf(open);
  const end = markdown.indexOf(`<!-- /bench:${key} -->`);
  if (start < 0 || end < 0) {
    throw new TypeError(`README.md is missing the '${key}' markers`);
  }
  return `${markdown.slice(0, start + open.length)}\n${body}\n${markdown.slice(end)}`;
}

function main() {
  const results = readResults();
  const blocks = blocksOf(results);
  const readme = readSource('README.md');
  const rendered = {
    'README.md': Object.entries(blocks).reduce((text, [key, body]) => replaceMarked(text, key, body), readme),
    'report.json': jsonText({ blocks, chart: chartOf(results) }),
  };
  const stale = Object.entries(rendered).filter(([path, text]) => readFileSync(resolve(root, path), 'utf8') !== text);
  if (flag('check')) {
    if (stale.length) {
      throw new Error(`${stale.map(([path]) => path).join(' and ')} behind results/: run \`bun run report\``);
    }
  } else {
    for (const [path, text] of stale) {
      writeFileSync(resolve(root, path), text);
    }
  }
  console.log(`report of ${RESULT_NAMES.join(', ')}: ${stale.map(([path]) => path).join(', ') || 'already current'}`);
}

if (import.meta.main) {
  main();
}
