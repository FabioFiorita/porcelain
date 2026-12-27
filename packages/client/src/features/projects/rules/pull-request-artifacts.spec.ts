import { expect, it } from 'vite-plus/test';
import {
  limitedHtmlNote,
  olderArtifactNote,
  pullRequestArtifactsView,
  type PullRequestArtifact,
} from './pull-request-artifacts.ts';

const artifact = (headSha: string | undefined): PullRequestArtifact => ({
  number: 1,
  name: 'report',
  kind: 'markdown',
  headSha,
});

it('says when an artifact was made for an older commit', () => {
  const head = 'a'.repeat(40);
  expect(olderArtifactNote(artifact(head), head)).toBeUndefined();
  expect(olderArtifactNote(artifact(undefined), head)).toBeUndefined();
  expect(olderArtifactNote(artifact('b'.repeat(40)), head)).toBe(
    'Made for an older commit, bbbbbbb',
  );
});

it('keeps the listed artifacts when a later read fails', () => {
  const items = [artifact(undefined)];
  expect(
    pullRequestArtifactsView({
      read: { kind: 'unavailable', reason: 'offline' },
      failed: false,
      waiting: false,
      previous: items,
    }),
  ).toEqual({ items, failed: true, reading: false });
});

it('says what an HTML artifact leaves out only when it leaves something out', () => {
  expect(limitedHtmlNote('<h1>Report</h1>')).toBeUndefined();
  expect(limitedHtmlNote('<img src="data:image/png;base64,AA">')).toBe(
    undefined,
  );
  expect(limitedHtmlNote('<script>run()</script>')).toContain('Scripts');
  expect(limitedHtmlNote('<img src="https://example.com/a.png">')).toContain(
    'outside images',
  );
});
