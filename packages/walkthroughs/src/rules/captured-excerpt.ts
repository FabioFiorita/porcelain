import { processFile } from '@pierre/diffs/utils/parsePatchFiles';
import type { WalkthroughBlock } from '../models/blocks.ts';
import type { WalkthroughJob } from '../models/walkthrough.ts';

const MAX_CAPTURED_HUNK_LENGTH = 1_048_576;

export function capturedExcerpt(
  job: WalkthroughJob,
  step: number,
  block?: number,
  node?: string,
) {
  if (job.run.state.status !== 'ready') return undefined;
  const blocks = job.run.state.content.stops[step - 1]?.blocks;
  const excerpt =
    block === undefined
      ? blocks?.find((item) => item.kind === 'diff_excerpt')
      : blocks?.[block - 1];
  if (excerpt?.kind === 'diagram' || excerpt?.kind === 'scenario') {
    const anchor =
      excerpt.kind === 'diagram'
        ? excerpt.nodes.find((item) => item.id === node)?.anchor
        : scenarioAnchor(excerpt, node);
    return anchor?.lines === undefined
      ? undefined
      : capturedDiffHunk(job.patch, { path: anchor.path, ...anchor.lines });
  }
  if (excerpt?.kind !== 'diff_excerpt') return undefined;
  return capturedDiffHunk(job.patch, excerpt);
}

function scenarioAnchor(
  scenario: Extract<WalkthroughBlock, { kind: 'scenario' }>,
  node: string | undefined,
) {
  const [, side, number] = /^(before|after):(\d+)$/.exec(node ?? '') ?? [];
  return side === undefined
    ? undefined
    : scenario[side === 'before' ? 'before' : 'after'][Number(number) - 1]
        ?.anchor;
}

export function capturedDiffHunk(
  patch: string,
  excerpt: Pick<
    Extract<WalkthroughBlock, { kind: 'diff_excerpt' }>,
    'path' | 'side' | 'start' | 'end'
  >,
) {
  const { path, side, start, end } = excerpt;
  if (start < 1 || end < start) return undefined;
  const matches: string[] = [];
  const options = { disableLineMatching: true, throwOnError: true };
  try {
    for (const section of patch.split(/(?=^diff --git )/m)) {
      const [header, ...hunks] = section.split(/(?=^@@ )/m);
      if (!header || hunks.length === 0) continue;
      const identity = processFile(header, options);
      if (
        !identity ||
        (side === 'old'
          ? (identity.prevName ?? identity.name)
          : identity.name) !== path
      )
        continue;
      const file = processFile(section, options);
      file?.hunks.forEach((hunk, index) => {
        const [first, count] =
          side === 'old'
            ? [hunk.deletionStart, hunk.deletionCount]
            : [hunk.additionStart, hunk.additionCount];
        if (start >= first && end < first + count && hunks[index] !== undefined)
          matches.push(`${header}${hunks[index]}`);
      });
    }
    const [match] = matches;
    return matches.length === 1 &&
      match &&
      match.length <= MAX_CAPTURED_HUNK_LENGTH
      ? match
      : undefined;
  } catch {
    return undefined;
  }
}
