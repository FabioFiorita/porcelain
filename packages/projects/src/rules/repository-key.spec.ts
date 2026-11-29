import { expect, it } from 'vite-plus/test';
import { repositoryKeyFromOrigin } from './repository-key.ts';

it('matches HTTPS and SSH forms of the same hosted repository without credentials', () => {
  expect(repositoryKeyFromOrigin('git@github.com:Example/Widgets.git')).toBe(
    'github.com/example/widgets',
  );
  expect(
    repositoryKeyFromOrigin(
      'https://account:token@github.com/example/widgets.git/?token=private',
    ),
  ).toBe('github.com/example/widgets');
});

it('preserves the host, namespace, port and case of a self-hosted repository', () => {
  expect(
    repositoryKeyFromOrigin('ssh://git@GIT.example.test:2222/team/Widgets.git'),
  ).toBe('git.example.test:2222/team/Widgets');
  expect(repositoryKeyFromOrigin('/srv/team/Widgets.git')).toBeUndefined();
  expect(
    repositoryKeyFromOrigin('file:///srv/team/Widgets.git'),
  ).toBeUndefined();
  expect(repositoryKeyFromOrigin(undefined)).toBeUndefined();
});

it('keeps absolute SCP paths distinct from home-relative paths', () => {
  expect(
    repositoryKeyFromOrigin('git@GIT.example.test:/srv/git/Widgets.git'),
  ).toBe('git.example.test//srv/git/Widgets');
  expect(
    repositoryKeyFromOrigin('git@git.example.test:srv/git/Widgets.git'),
  ).toBe('git.example.test/srv/git/Widgets');
});
