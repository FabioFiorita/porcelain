import { expect, it } from 'vite-plus/test';
import { pullRequestLink } from './pull-request-link.ts';
import { repositoryKeyFromOrigin } from './repository-key.ts';

it.each([
  'https://github.com/Example/Widgets/pull/42',
  'https://github.com/example/widgets.git/pull/42/files',
  'https://github.com/example/widgets/pull/42/commits/0123abc?diff=split',
  'https://github.com/example/widgets/pull/42#discussion_r1',
])('reads %s as pull request 42 of the repository its clones share', (link) => {
  expect(pullRequestLink(link)).toEqual({
    repositoryKey: repositoryKeyFromOrigin(
      'git@github.com:Example/Widgets.git',
    ),
    number: 42,
  });
});

it.each([
  'http://github.com/example/widgets/pull/42',
  'https://github.com.evil.test/example/widgets/pull/42',
  'https://github.com:444/example/widgets/pull/42',
  'https://token@github.com/example/widgets/pull/42',
  'https://github.com/example/widgets/pull/0',
  'https://github.com/example/widgets/pull/42/../../../evil',
  'https://github.com/example/../pull/42',
  'https://github.com/example/widgets/issues/42',
  'https://github.com/example/widgets/pull/42/files/extra',
  'porcelain://open?path=/tmp',
  'not a link',
])('refuses %s, which is not one GitHub pull request', (link) => {
  expect(pullRequestLink(link)).toBeUndefined();
});
