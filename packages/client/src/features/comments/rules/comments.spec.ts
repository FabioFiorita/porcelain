import { describe, expect, it } from 'vite-plus/test';
import { reviewFormBinding } from '../commands/review-form.ts';
import {
  commentFailureText,
  commentSpread,
  inlineReviewLocation,
  quotedAnswer,
  reviewForm,
  reviewFormFrom,
  reviewRequest,
  reviewVerdicts,
  type DraftComment,
} from './comments.ts';

const comment = (anchor: DraftComment['anchor']): DraftComment => ({
  id: JSON.stringify(anchor),
  anchor,
  text: 'Please rename this.',
  headOid: 'a'.repeat(40),
  createdAt: '2026-11-25T00:00:00.000Z',
  updatedAt: '2026-11-25T00:00:00.000Z',
  publication: { status: 'draft' },
  outdated: false,
});

describe('comment summary', () => {
  it('counts distinct files and the comments on the Walkthrough', () => {
    expect(
      commentSpread([
        comment({ kind: 'file', path: 'a.ts' }),
        comment({
          kind: 'lines',
          path: 'a.ts',
          side: 'additions',
          start: 1,
          end: 2,
          text: 'x',
        }),
        comment({ kind: 'file', path: 'b.ts' }),
        comment({ kind: 'step', title: 'Keep it' }),
      ]),
    ).toBe('on 2 files, 1 on the Walkthrough');
    expect(commentSpread([comment({ kind: 'file', path: 'a.ts' })])).toBe(
      'on 1 file',
    );
    expect(
      commentSpread([
        comment({ kind: 'node', title: 'Keep it', node: 'view' }),
      ]),
    ).toBe('1 on the Walkthrough');
  });
});

describe('review preview', () => {
  const preview = {
    kind: 'available' as const,
    pullRequest: {
      owner: 'acme',
      repo: 'notes',
      number: 4,
      url: 'https://example.com/4',
      title: 'Search',
    },
    comparison: {
      headOid: 'a'.repeat(40),
      baseRef: 'main',
      mergeBaseOid: 'b'.repeat(40),
    },
    readOid: 'a'.repeat(40),
    deciding: 'allowed' as 'allowed' | 'own-pull-request' | 'other-commit',
    inline: [
      {
        id: 'one',
        path: 'src/a.ts',
        side: 'LEFT' as const,
        startLine: 3,
        line: 5,
        body: 'First',
      },
      {
        id: 'two',
        path: 'src/b.ts',
        side: 'RIGHT' as const,
        line: 9,
        body: 'Second',
      },
    ],
    general: [
      {
        id: 'three',
        location: 'Step · Keep it',
        reason: 'step' as const,
        body: 'Third',
      },
    ],
  };

  it('places each inline comment on its file, range and side', () => {
    expect(preview.inline.map(inlineReviewLocation)).toEqual([
      'src/a.ts:3-5 (removed)',
      'src/b.ts:9',
    ]);
  });

  it('starts from every previewed body and confirms the previewed destination and head with trimmed bodies', () => {
    let form = reviewForm(preview);
    const update = (change: (current: typeof form) => typeof form) => {
      form = change(form);
    };
    reviewFormBinding([form, update], preview, 'comment').edit('one')(
      ' First! ',
    );
    reviewFormBinding([form, update], preview, 'comment').setSummary(
      'Looks good',
    );
    const bound = reviewFormBinding([form, update], preview, 'comment');
    expect(bound.body('one')).toBe(' First! ');
    expect(bound.request).toEqual({
      pullRequest: { owner: 'acme', repo: 'notes', number: 4 },
      comparison: preview.comparison,
      verdict: 'comment',
      summary: 'Looks good',
      bodies: { one: 'First!', two: 'Second', three: 'Third' },
    });
  });

  it('counts the review as edited once a summary is typed or a body changes', () => {
    let form = reviewForm(preview);
    const update = (change: (current: typeof form) => typeof form) => {
      form = change(form);
    };
    expect(reviewFormBinding([form, update], preview, 'comment').edited).toBe(
      false,
    );
    reviewFormBinding([form, update], preview, 'comment').setSummary('  ');
    expect(reviewFormBinding([form, update], preview, 'comment').edited).toBe(
      false,
    );
    reviewFormBinding([form, update], preview, 'comment').edit('two')(
      'Second, again',
    );
    expect(reviewFormBinding([form, update], preview, 'comment').edited).toBe(
      true,
    );
    reviewFormBinding([form, update], preview, 'comment').edit('two')('Second');
    reviewFormBinding([form, update], preview, 'comment').setSummary('Ship it');
    expect(reviewFormBinding([form, update], preview, 'comment').edited).toBe(
      true,
    );
  });

  it('restores what was typed when the review is previewed again', () => {
    const kept = {
      preview,
      form: {
        summary: 'Two notes',
        bodies: { one: 'First, typed', two: 'Second, typed', three: 'Third' },
      },
    };
    const [one, two, ...rest] = [...preview.inline];
    const again = {
      ...preview,
      inline: [one!, { ...two!, body: 'Second, changed in the list' }, ...rest],
      general: [],
    };
    expect(reviewFormFrom(again, kept)).toEqual({
      summary: 'Two notes',
      bodies: { one: 'First, typed', two: 'Second, changed in the list' },
    });
    const elsewhere = {
      ...preview,
      pullRequest: { ...preview.pullRequest, number: 5 },
    };
    expect(reviewFormFrom(elsewhere, kept)).toEqual(reviewForm(elsewhere));
  });

  it('refuses to post while any previewed comment is emptied', () => {
    let form = reviewForm(preview);
    reviewFormBinding(
      [
        form,
        (change) => {
          form = change(form);
        },
      ],
      preview,
      'comment',
    ).edit('two')('  ');
    expect(reviewRequest(form, preview, 'comment')).toBeUndefined();
  });

  it('approves without words, and requests changes only with some', () => {
    const bare = { ...preview, inline: [], general: [] };
    const form = reviewForm(bare);
    expect(reviewRequest(form, bare, 'approve')).toMatchObject({
      verdict: 'approve',
      bodies: {},
    });
    expect(reviewRequest(form, bare, 'comment')).toBeUndefined();
    expect(reviewRequest(form, bare, 'request-changes')).toBeUndefined();
    expect(
      reviewRequest({ ...form, summary: 'Rename it' }, bare, 'request-changes'),
    ).toMatchObject({ verdict: 'request-changes', summary: 'Rename it' });
    expect(
      reviewRequest(reviewForm(preview), preview, 'request-changes'),
    ).toBeDefined();
  });

  it('offers only comments on your own pull request, and only for the commit read here', () => {
    const offered = (deciding: typeof preview.deciding) =>
      reviewVerdicts({ ...preview, deciding })
        .filter((entry) => !entry.disabled)
        .map((entry) => entry.verdict);
    expect(offered('allowed')).toEqual([
      'comment',
      'approve',
      'request-changes',
    ]);
    expect(offered('other-commit')).toEqual(['comment']);
    expect(
      reviewVerdicts({ ...preview, deciding: 'own-pull-request' }),
    ).toHaveLength(1);
  });
});

it('shows a short server message and falls back for anything else', () => {
  expect(commentFailureText(new Error('Too long.'), 'Not saved.')).toBe(
    'Too long.',
  );
  expect(commentFailureText({ message: '' }, 'Not saved.')).toBe('Not saved.');
  expect(commentFailureText('x'.repeat(400), 'Not saved.')).toBe('Not saved.');
});

it('quotes every line of the question above the agent’s answer', () => {
  expect(quotedAnswer('Why local?\nAnd later?', 'The owner decides.')).toBe(
    '> Why local?\n> And later?\n\nThe owner decides.',
  );
});
