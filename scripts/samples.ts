import type { Step } from '../tools/lifecycle';

/**
 * One step lifted out of a `flow.ts`, so the report shows the code that ran and not a copy of it, without the `() =>`
 * that is there for the harness. Leans on the file being formatted, and throws rather than guesses.
 */
export function sampleOf(flow: string, step: Step): string {
  const lines = flow.split('\n');
  const start = lines.findIndex((line) => line.startsWith(`    ${step}:`));
  const length = lines.slice(start + 1).findIndex((line) => /^ {0,4}\S/.test(line));
  if (start < 0 || length < 0) {
    throw new TypeError(`the flow has no '${step}' this can read`);
  }
  const [first, ...rest] = lines.slice(
    start,
    start + 1 + length + (/^ {4}[}\])]/.test(lines[start + 1 + length]) ? 1 : 0),
  );
  const opening = first.replace(/^ {4}\w+: (?:async )?\(\) =>\s*/, '');
  const by = opening ? 4 : 6;
  return [...(opening ? [opening] : []), ...rest.map((line) => line.slice(by))].join('\n').replace(/,$/, '');
}
