import {
  areUniqueLines,
  followedLines,
} from '@porcelain/kernel/followed-lines';
import type {
  CommentSide,
  DraftComment,
  DraftCommentAnchor,
  DraftCommentView,
  GeneralReviewComment,
  InlineReviewComment,
  PullRequestDiff,
  ReviewDeciding,
  ReviewPlan,
} from '../models/draft-comment.ts';

export type PatchLines = Record<CommentSide, ReadonlyMap<number, string>>;

const HUNK = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/;

function splitLines(text: string): string[] {
  return text.split(/\r?\n/);
}

export function patchLines(patch: string): PatchLines {
  const additions = new Map<number, string>();
  const deletions = new Map<number, string>();
  let inHunk = false;
  let left = 0;
  let right = 0;
  for (const line of splitLines(patch.replace(/\r?\n$/, ''))) {
    const header = HUNK.exec(line);
    if (header) {
      inHunk = true;
      left = Number(header[1]);
      right = Number(header[2]);
      continue;
    }
    if (!inHunk || line.startsWith('\\')) continue;
    const marker = line[0];
    const text = line.slice(1);
    if (marker === '+') {
      additions.set(right, text);
      right += 1;
    } else if (marker === '-') {
      deletions.set(left, text);
      left += 1;
    } else if (marker === ' ' || line === '') {
      additions.set(right, text);
      deletions.set(left, text);
      right += 1;
      left += 1;
    }
  }
  return { additions, deletions };
}

export function followedPath(anchor: DraftCommentAnchor): string | undefined {
  return anchor.kind === 'lines' && anchor.side === 'additions'
    ? anchor.path
    : undefined;
}

export function anchorInFile(
  anchor: DraftCommentAnchor,
  currentText: string | undefined,
): DraftCommentAnchor {
  return anchor.kind === 'lines' &&
    anchor.side === 'additions' &&
    currentText !== undefined &&
    areUniqueLines(currentText, anchor)
    ? { ...anchor, unique: true }
    : anchor;
}

export function draftPlace(
  anchor: DraftCommentAnchor,
  currentText: string | undefined,
): Pick<DraftCommentView, 'anchor' | 'outdated' | 'movedFrom'> {
  if (anchor.kind !== 'lines' || anchor.side === 'deletions')
    return { anchor, outdated: false };
  const found =
    currentText === undefined ? undefined : followedLines(currentText, anchor);
  if (!found) return { anchor, outdated: true };
  const { start, end } = anchor;
  return found.start === start
    ? { anchor, outdated: false }
    : {
        anchor: { ...anchor, ...found },
        outdated: false,
        movedFrom: { start, end },
      };
}

export function outdatedCheckPaths(
  drafts: readonly DraftComment[],
): readonly string[] {
  return [
    ...new Set(
      drafts.flatMap((draft) =>
        draft.publication.status === 'draft'
          ? (followedPath(draft.anchor) ?? [])
          : [],
      ),
    ),
  ];
}

function lineRange(start: number, end: number) {
  return start === end ? `${start}` : `${start}-${end}`;
}

function commentLocation(anchor: DraftCommentAnchor): string {
  switch (anchor.kind) {
    case 'lines':
      return `${anchor.path}:${lineRange(anchor.start, anchor.end)}${anchor.side === 'deletions' ? ' (removed lines)' : ''}`;
    case 'file':
      return anchor.path;
    case 'step':
      return `Walkthrough step “${anchor.title}”`;
    case 'node':
      return `Walkthrough step “${anchor.title}”, diagram node “${anchor.node}”`;
  }
}

function textAt(
  lines: ReadonlyMap<number, string>,
  { start, end }: { readonly start: number; readonly end: number },
): string | undefined {
  const texts: string[] = [];
  for (let line = start; line <= end; line += 1) {
    const text = lines.get(line);
    if (text === undefined) return undefined;
    texts.push(text);
  }
  return texts.join('\n');
}

function inlineComment(
  draft: DraftCommentView,
  diff: PullRequestDiff,
  parsed: Map<string, PatchLines | undefined>,
): InlineReviewComment | GeneralReviewComment['reason'] {
  const anchor = draft.anchor;
  if (anchor.kind !== 'lines') return anchor.kind;
  if (draft.outdated) return 'outdated';
  if (!parsed.has(anchor.path)) {
    const file = diff.files.find((entry) => entry.path === anchor.path);
    parsed.set(
      anchor.path,
      file?.patch === undefined ? undefined : patchLines(file.patch),
    );
  }
  const lines = parsed.get(anchor.path)?.[anchor.side];
  if (!lines) return 'not-in-pull-request';
  const place = [anchor, draft.movedFrom].find(
    (span) => span && textAt(lines, span) === anchor.text,
  );
  if (!place) return 'not-in-pull-request';
  return {
    id: draft.id,
    path: anchor.path,
    side: anchor.side === 'additions' ? 'RIGHT' : 'LEFT',
    ...(place.start < place.end ? { startLine: place.start } : {}),
    line: place.end,
    body: draft.text,
  };
}

export function planPullRequestReview(
  drafts: readonly DraftCommentView[],
  diff: PullRequestDiff,
): ReviewPlan {
  const parsed = new Map<string, PatchLines | undefined>();
  const inline: InlineReviewComment[] = [];
  const general: GeneralReviewComment[] = [];
  for (const draft of drafts) {
    if (draft.publication.status !== 'draft') continue;
    const placed = inlineComment(draft, diff, parsed);
    if (typeof placed === 'string')
      general.push({
        id: draft.id,
        location: commentLocation(draft.anchor),
        reason: placed,
        body: draft.text,
      });
    else inline.push(placed);
  }
  return { inline, general };
}

function reviewBody(
  summary: string,
  general: readonly Pick<GeneralReviewComment, 'location' | 'body'>[],
): string {
  const parts = summary.trim() ? [summary.trim()] : [];
  for (const comment of general)
    parts.push(`**${comment.location}**\n\n${comment.body}`);
  return parts.join('\n\n');
}

function fence(text: string) {
  const longest = Math.max(
    2,
    ...[...text.matchAll(/`+/g)].map((match) => match[0].length),
  );
  const ticks = '`'.repeat(longest + 1);
  return `${ticks}\n${text}\n${ticks}`;
}

function anchorGroup(anchor: DraftCommentAnchor): string {
  switch (anchor.kind) {
    case 'lines':
    case 'file':
      return `\`${anchor.path}\``;
    case 'step':
    case 'node':
      return `Walkthrough step “${anchor.title}”`;
  }
}

function itemHeading(draft: DraftCommentView): string {
  const anchor = draft.anchor;
  const outdated = draft.outdated
    ? ' (outdated: these lines changed after the comment was written)'
    : '';
  switch (anchor.kind) {
    case 'lines':
      return `### ${anchor.side === 'deletions' ? 'Removed lines' : anchor.start === anchor.end ? 'Line' : 'Lines'} ${lineRange(anchor.start, anchor.end)}${outdated}`;
    case 'file':
      return '### Whole file';
    case 'step':
      return '### The step';
    case 'node':
      return `### Diagram node “${anchor.node}”`;
  }
}

export function draftCommentsMarkdown(input: {
  readonly branch: string;
  readonly headOid: string;
  readonly comments: readonly DraftCommentView[];
  readonly command: string;
}): string {
  const open = input.comments.filter(
    (comment) => comment.publication.status === 'draft',
  );
  const lines = [
    `# Review comments on \`${input.branch}\``,
    '',
    `Head commit \`${input.headOid}\`. ${open.length === 1 ? '1 comment' : `${open.length} comments`} to address. Line numbers refer to the files as they are now; removed lines refer to the base.`,
  ];
  const groups = new Map<string, DraftCommentView[]>();
  for (const comment of open) {
    const key = anchorGroup(comment.anchor);
    groups.set(key, [...(groups.get(key) ?? []), comment]);
  }
  for (const [group, comments] of groups) {
    lines.push('', `## ${group}`);
    for (const comment of comments) {
      lines.push('', itemHeading(comment));
      if (comment.anchor.kind === 'lines')
        lines.push('', fence(comment.anchor.text));
      lines.push('', comment.text.trim());
    }
  }
  if (open.length === 0) lines.push('', 'No open comments.');
  lines.push(
    '',
    '---',
    '',
    `Print these comments again from this worktree with \`${input.command}\`.`,
  );
  return `${lines.join('\n')}\n`;
}

function onePerPosition(inline: readonly InlineReviewComment[]) {
  const positions = new Map<string, Omit<InlineReviewComment, 'id'>>();
  for (const { id: _id, ...comment } of inline) {
    const { path, side, startLine, line } = comment;
    const position = JSON.stringify([path, side, startLine, line]);
    const earlier = positions.get(position);
    positions.set(
      position,
      earlier
        ? { ...earlier, body: `${earlier.body}\n\n${comment.body}` }
        : comment,
    );
  }
  return [...positions.values()];
}

export function reviewPayload(plan: ReviewPlan, summary: string) {
  const comments = onePerPosition(plan.inline);
  const general = plan.general.map((comment) => ({
    ...comment,
    body: comment.body.trim(),
  }));
  const body = reviewBody(summary, general);
  return {
    published: [...plan.inline, ...general].map(({ id, body }) => ({
      id,
      text: body,
    })),
    body:
      body ||
      (comments.length === 0
        ? ''
        : comments.length === 1
          ? '1 inline comment.'
          : `${comments.length} inline comments.`),
    comments,
  };
}

export function reviewDeciding(input: {
  readonly author: string | undefined;
  readonly account: string;
  readonly headOid: string;
  readonly readOid: string;
}): ReviewDeciding {
  if (input.author?.toLowerCase() === input.account.toLowerCase())
    return 'own-pull-request';
  return input.headOid === input.readOid ? 'allowed' : 'other-commit';
}
