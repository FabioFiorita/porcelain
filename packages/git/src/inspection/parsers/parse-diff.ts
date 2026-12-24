import { Effect } from 'effect';
import type { GitLimits } from '../../shared/dtos/git-limits.ts';
import type { GitDiffResult } from '../dtos/git-diff.ts';
import { InvalidGitDiffError } from '../../shared/errors/invalid-git-diff-error.ts';
import { parseRawDiffEffect } from './parse-raw-diff.ts';
import { quoteGitPath } from './quote-git-path.ts';

const SECTION_HEADER = Buffer.from('diff --git ');
const LINE_SECTION_HEADER = Buffer.from('\ndiff --git ');

export function diffKey(paths: readonly (string | null)[]): string {
  return [...new Set(paths)]
    .filter((path): path is string => path !== null)
    .join('\0');
}

export const parseDiff = Effect.fn('Git.parseDiff')(function* (
  output: Buffer,
  limits: GitLimits,
  hideWhitespace: boolean = false,
) {
  const { entries, end } = yield* parseRawDiffEffect(output);
  const sections = splitSections(output.subarray(end));
  const results = new Map<string, GitDiffResult>();
  let at = 0;
  for (const entry of entries) {
    const first = sections[at];
    if (hideWhitespace && !belongsTo(first, entry)) continue;
    const second = entry.status === 'T' ? sections[at + 1] : undefined;
    if (first === undefined || (entry.status === 'T' && second === undefined))
      return yield* Effect.fail(new InvalidGitDiffError());
    results.set(
      diffKey([entry.oldPath, entry.newPath]),
      classify(second ? typeChange(first, second) : first, limits),
    );
    at += second ? 2 : 1;
  }
  if (at !== sections.length)
    return yield* Effect.fail(new InvalidGitDiffError());
  return results;
});

function belongsTo(
  section: Buffer | undefined,
  entry: { oldPath: string | null; newPath: string | null },
): boolean {
  const from = quoteGitPath(`a/${entry.oldPath ?? entry.newPath}`);
  const to = quoteGitPath(`b/${entry.newPath ?? entry.oldPath}`);
  const header = Buffer.from(`diff --git ${from} ${to}\n`);
  return section?.subarray(0, header.length).equals(header) === true;
}

function splitSections(patch: Buffer): Buffer[] {
  const starts: number[] = patch
    .subarray(0, SECTION_HEADER.length)
    .equals(SECTION_HEADER)
    ? [0]
    : [];
  for (
    let at = patch.indexOf(LINE_SECTION_HEADER);
    at !== -1;
    at = patch.indexOf(LINE_SECTION_HEADER, at + 1)
  )
    starts.push(at + 1);
  return starts.map((start, index) =>
    patch.subarray(start, starts[index + 1] ?? patch.length),
  );
}

function typeChange(removed: Buffer, added: Buffer): Buffer {
  const before = splitHunk(removed);
  const after = splitHunk(added);
  const path = /^(?:---|\+\+\+) ("?)[ab]\/(.*)$/mu.exec(
    before.header + after.header,
  );
  const oldMode = /^deleted file mode (\d+)$/mu.exec(before.header)?.[1];
  const newMode = /^new file mode (\d+)$/mu.exec(after.header)?.[1];
  const oldId = /^index ([0-9a-f]+)\.\./mu.exec(before.header)?.[1];
  const newId = /^index [0-9a-f]+\.\.([0-9a-f]+)/mu.exec(after.header)?.[1];
  if (!path || !oldMode || !newMode || !oldId || !newId)
    return Buffer.concat([removed, added]);
  const [, quote, name] = path;
  return Buffer.from(
    [
      before.header.slice(0, before.header.indexOf('\n')),
      `old mode ${oldMode}`,
      `new mode ${newMode}`,
      `index ${oldId}..${newId}`,
      `--- ${quote}a/${name}`,
      `+++ ${quote}b/${name}`,
      `@@ -${before.from} +${after.to} @@`,
      before.lines + after.lines,
    ].join('\n'),
    'latin1',
  );
}

function splitHunk(section: Buffer) {
  const text = section.toString('latin1');
  const hunk = /^@@ -(\S+) \+(\S+) @@.*\n/mu.exec(text);
  return {
    header: hunk ? text.slice(0, hunk.index) : text,
    from: hunk?.[1] ?? '0,0',
    to: hunk?.[2] ?? '0,0',
    lines: hunk ? text.slice(hunk.index + hunk[0].length) : '',
  };
}

const OBJECT_IDS = /^index ([0-9a-f]{40,64})\.\.([0-9a-f]{40,64})\b/mu;
const NO_OBJECT = /^0+$/u;

function binaryChange(patch: string): GitDiffResult {
  const [, from, to] = OBJECT_IDS.exec(patch) ?? [];
  return {
    kind: 'binary',
    ...(from && !NO_OBJECT.test(from) ? { oldObjectId: from } : {}),
    ...(to && !NO_OBJECT.test(to) ? { newObjectId: to } : {}),
  };
}

function classify(section: Buffer, limits: GitLimits): GitDiffResult {
  if (section.byteLength > limits.inspection.patchBytes)
    return { kind: 'omitted', reason: 'size-limit' };
  let patch: string;
  try {
    patch = new TextDecoder('utf-8', { fatal: true }).decode(section);
  } catch {
    return { kind: 'omitted', reason: 'unsupported-encoding' };
  }
  if (/^Binary files .* differ$/mu.test(patch)) return binaryChange(patch);
  return { kind: /^@@ /mu.test(patch) ? 'text' : 'metadata-only', patch };
}
