import { temporaryRoot } from '@porcelain/kernel/test-kit/temporary-root';
import { NodeServices } from '@effect/platform-node';
import { Effect } from 'effect';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
} from 'vite-plus/test';
import { readOriginUrl } from './read-origin-url.ts';
import { gitLimits } from '../../../spec/fixtures/git-limits.ts';

let repository: string;

beforeEach(() => {
  repository = mkdtempSync(join(temporaryRoot, 'porcelain-origin-'));
  execFileSync('git', ['init', '-q', repository]);
});

afterEach(() => {
  rmSync(repository, { recursive: true, force: true });
});

function read(checkout: string) {
  return Effect.runPromise(
    readOriginUrl(checkout, gitLimits).pipe(Effect.provide(NodeServices.layer)),
  );
}

describe('readOriginUrl', () => {
  it('reads the URL of the origin remote', async () => {
    execFileSync('git', [
      '-C',
      repository,
      'remote',
      'add',
      'origin',
      'https://example.com/team/api.git',
    ]);
    expect(await read(repository)).toBe('https://example.com/team/api.git');
  });

  it.each([
    ['git@work:team/api.git', 'git@github.com:team/api.git'],
    ['ssh://git@work:22/team/api.git', 'git@github.com:team/api.git'],
    ['git@over-https:/team/api.git', 'git@github.com:team/api.git'],
    ['git@elsewhere:team/api.git', 'git@elsewhere:team/api.git'],
    ['git@unknown:team/api.git', 'git@unknown:team/api.git'],
    ['-oProxyCommand=x:team/api.git', '-oProxyCommand=x:team/api.git'],
  ])('reads %s through the SSH configuration', async (origin, expected) => {
    const bin = join(repository, 'bin');
    mkdirSync(bin);
    writeFileSync(
      join(bin, 'ssh'),
      `#!/bin/sh
case "$1 $2" in
  '-G git@work') echo 'hostname github.com' ;;
  '-G git@over-https') echo 'port 443'; echo 'hostname ssh.github.com' ;;
  '-G git@elsewhere') echo 'hostname git.example.com' ;;
  *) echo 'hostname github.com' ; exit 255 ;;
esac
`,
      { mode: 0o755 },
    );
    const path = process.env.PATH;
    onTestFinished(() => {
      process.env.PATH = path;
    });
    process.env.PATH = `${bin}:${path}`;
    execFileSync('git', [
      '-C',
      repository,
      'config',
      'remote.origin.url',
      origin,
    ]);
    expect(await read(repository)).toBe(expected);
  });

  it('answers nothing for a repository without an origin', async () => {
    expect(await read(repository)).toBeUndefined();
  });

  it('fails with the Git refusal for a folder that is not a repository', async () => {
    const folder = mkdtempSync(
      join(temporaryRoot, 'porcelain-not-a-repository-'),
    );
    try {
      const error = await Effect.runPromise(
        Effect.flip(readOriginUrl(folder, gitLimits)).pipe(
          Effect.provide(NodeServices.layer),
        ),
      );
      expect(error).toMatchObject({ _tag: 'GitCommandError', exitCode: 128 });
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
