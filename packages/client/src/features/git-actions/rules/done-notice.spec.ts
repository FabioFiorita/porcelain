import { expect, it } from 'vite-plus/test';
import { doneNotice, groupsDoneNotice } from './done-notice.ts';

const oid = 'a'.repeat(40);
const branch = {
  name: 'topic',
  upstream: 'origin/topic',
  ahead: 2,
  behind: 0,
  stashes: [{ oid, message: 'On topic: Half done' }],
};
const push = {
  action: 'push',
  remoteName: 'origin',
  destinationRef: 'refs/heads/topic',
  allowCreate: false,
} as const;

it('names the commit by its subject', () => {
  expect(
    doneNotice(
      { action: 'commit', message: 'Add search\n\nWhy it helps', paths: [] },
      'succeeded',
    ),
  ).toEqual({
    title: 'Committed',
    description: 'Add search',
    type: 'success',
  });
  expect(groupsDoneNotice(['Add search\n\nWhy', 'Fix typo'])).toEqual({
    title: '2 commits made',
    description: 'Add search, Fix typo',
    type: 'success',
  });
});

it('says what was pushed where, without a count when nothing was known about the remote copy', () => {
  expect(doneNotice(push, 'succeeded', branch)).toEqual({
    title: 'Pushed 2 commits',
    description: 'To `origin/topic`',
    type: 'success',
  });
  expect(
    doneNotice(push, 'succeeded', { ...branch, upstream: undefined, ahead: 0 })
      .title,
  ).toBe('Pushed');
  expect(doneNotice(push, 'no-change', branch).title).toBe('Nothing to push');
});

it('names the stash that came back', () => {
  expect(
    doneNotice(
      { action: 'stash-pop', stashOid: oid, restoreIndex: false },
      'succeeded',
      branch,
    ),
  ).toEqual({
    title: 'Stash popped',
    description: 'On topic: Half done',
    type: 'success',
  });
});
