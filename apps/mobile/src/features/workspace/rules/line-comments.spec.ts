import { expect, it } from 'vite-plus/test';
import type { DraftComment } from '@porcelain/client/comments/rules';
import {
  attachedDrafts,
  codeLines,
  lineCommentAnchor,
  noteComment,
  selectionLabel,
  withDraftNotes,
  withUnfinished,
} from './line-comments';

const diff = [
  { id: 'h', kind: 'gap' as const, text: '@@ -1,3 +1,3 @@' },
  { id: 'a', kind: 'context' as const, text: 'one', oldLine: 1, newLine: 1 },
  { id: 'b', kind: 'removed' as const, text: 'two', oldLine: 2 },
  { id: 'c', kind: 'added' as const, text: 'TWO', newLine: 2 },
  { id: 'd', kind: 'context' as const, text: 'three', oldLine: 3, newLine: 3 },
];

function draft(id: string, anchor: DraftComment['anchor'], text = 'Why?') {
  return {
    id,
    anchor,
    text,
    headOid: 'h',
    createdAt: '2026-11-25T10:00:00Z',
    updatedAt: '2026-11-25T10:00:00Z',
    publication: { status: 'draft' as const },
    outdated: false,
  };
}

it('snapshots the selected lines from the side they were chosen on', () => {
  expect(
    lineCommentAnchor('src/a.ts', diff, {
      startLine: 2,
      endLine: 3,
      side: 'additions',
    }),
  ).toEqual({
    anchor: {
      kind: 'lines',
      path: 'src/a.ts',
      side: 'additions',
      start: 2,
      end: 3,
      text: 'TWO\nthree',
    },
  });
  expect(
    lineCommentAnchor('src/a.ts', diff, {
      startLine: 2,
      endLine: 2,
      side: 'deletions',
    }),
  ).toMatchObject({ anchor: { side: 'deletions', text: 'two' } });
});

it('treats a plain file selection as new-side lines and orders the range', () => {
  expect(
    lineCommentAnchor('notes.md', codeLines('a\r\nb\nc'), {
      startLine: 3,
      endLine: 2,
    }),
  ).toEqual({
    anchor: {
      kind: 'lines',
      path: 'notes.md',
      side: 'additions',
      start: 2,
      end: 3,
      text: 'b\nc',
    },
  });
});

it('refuses a selection too long to keep as a snapshot', () => {
  const long = codeLines(
    Array.from({ length: 2000 }, () => 'x'.repeat(40)).join('\n'),
  );
  expect(
    lineCommentAnchor('big.ts', long, { startLine: 1, endLine: 2000 }),
  ).toEqual({ refused: 'Select fewer lines to comment on them.' });
});

it('places each draft after its last line, and file drafts first', () => {
  const lines = withDraftNotes(diff, [
    draft('1', {
      kind: 'lines',
      path: 'src/a.ts',
      side: 'additions',
      start: 2,
      end: 3,
      text: 'TWO\nthree',
    }),
    draft('2', { kind: 'file', path: 'src/a.ts' }, 'Split\nthis file'),
    draft('3', {
      kind: 'lines',
      path: 'src/a.ts',
      side: 'deletions',
      start: 2,
      end: 2,
      text: 'two',
    }),
  ]);
  expect(lines.map((line) => line.id)).toEqual([
    'comment:2',
    'h',
    'a',
    'b',
    'comment:3',
    'c',
    'd',
    'comment:1',
  ]);
  expect(lines[0]).toEqual({
    id: 'comment:2',
    kind: 'gap',
    text: 'File · Draft: Split this file',
  });
  expect(lines[7]?.text).toBe('Lines 2–3 · Draft: Why?');
  expect(lines[4]?.text).toBe('Removed line 2 · Draft: Why?');
});

it('reads back which draft a note row stands for', () => {
  expect(noteComment('comment:abc')).toBe('abc');
  expect(noteComment('gap-3')).toBeUndefined();
  expect(selectionLabel({ startLine: 4, endLine: 9 })).toBe('Lines 4–9');
});

it('keeps an outdated draft editable above a diff whose lines still match the old snapshot', () => {
  const lines = withDraftNotes(diff, [
    {
      ...draft(
        'old',
        {
          kind: 'lines',
          path: 'src/a.ts',
          side: 'additions',
          start: 2,
          end: 2,
          text: 'TWO',
        },
        'Keep this text',
      ),
      outdated: true,
    },
  ]);
  expect(lines[0]).toEqual({
    id: 'comment:old',
    kind: 'gap',
    text: 'Original line 2 · Outdated draft: Keep this text',
  });
  expect(noteComment(lines[0]?.id ?? '')).toBe('old');
  expect(lines.slice(1)).toEqual(diff);
});

it('keeps a draft above the diff when only the end of its cited range still matches', () => {
  const moved = [
    ...diff,
    { id: 'e', kind: 'added' as const, text: 'moved text', newLine: 4 },
  ];
  const lines = withDraftNotes(moved, [
    draft('changed', {
      kind: 'lines',
      path: 'src/a.ts',
      side: 'additions',
      start: 2,
      end: 3,
      text: 'moved text\nthree',
    }),
  ]);
  expect(lines[0]?.text).toBe('Original lines 2–3 · Draft: Why?');
  expect(lines.slice(1)).toEqual(moved);
});

it('keeps a draft above the diff when the cited lines are split across hunks', () => {
  const sparse = [
    ...diff.slice(0, 4),
    { id: 'h2', kind: 'gap' as const, text: '@@ -5,1 +5,1 @@' },
    { id: 'e', kind: 'added' as const, text: 'five', newLine: 5 },
  ];
  const lines = withDraftNotes(sparse, [
    draft('gap', {
      kind: 'lines',
      path: 'src/a.ts',
      side: 'additions',
      start: 2,
      end: 5,
      text: 'TWO\nfive',
    }),
  ]);
  expect(lines[0]?.text).toBe('Original lines 2–5 · Draft: Why?');
  expect(lines.slice(1)).toEqual(sparse);
});

it('shows a half-written comment on its line, an unsaved edit in place of its draft, and one whose line changed above the diff', () => {
  const on = (start: number, text: string): DraftComment['anchor'] => ({
    kind: 'lines',
    path: 'src/a.ts',
    side: 'additions',
    start,
    end: start,
    text,
  });
  const lines = withDraftNotes(
    diff,
    withUnfinished(
      [draft('saved', on(3, 'three'))],
      [
        { id: 'new', anchor: on(2, 'TWO'), text: 'Why cap' },
        { id: 'gone', anchor: on(2, 'too'), text: 'Rename' },
        {
          id: 'edit',
          anchor: on(3, 'three'),
          commentId: 'saved',
          text: 'Why, and',
        },
        { id: 'blank', anchor: on(2, 'TWO'), text: '  ' },
      ],
    ),
  );
  expect(lines.map(({ text }) => text)).toEqual([
    'Original line 2 · Unfinished: Rename',
    '@@ -1,3 +1,3 @@',
    'one',
    'two',
    'TWO',
    'Line 2 · Unfinished: Why cap',
    'three',
    'Line 3 · Unfinished: Why, and',
  ]);
});

it('puts a comment that moved on the line the shown version has it', () => {
  const comment = {
    ...draft('moved', {
      kind: 'lines',
      path: 'src/a.ts',
      side: 'additions',
      start: 5,
      end: 5,
      text: 'TWO',
    }),
    movedFrom: { start: 2, end: 2 },
  };
  expect(attachedDrafts(diff, [comment])).toEqual([comment]);
  expect(attachedDrafts(diff, [{ ...comment, movedFrom: undefined }])).toEqual(
    [],
  );
});
