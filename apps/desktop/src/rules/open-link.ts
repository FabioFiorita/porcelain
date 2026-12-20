import { Schema } from 'effect';
import type { OpenTarget } from '@porcelain/contracts/projects';
import {
  PATH_LENGTH,
  projectIdSchema,
  worktreeIdSchema,
} from '@porcelain/contracts/shared';

export type OpenLink =
  | { kind: 'worktree'; target: OpenTarget }
  | { kind: 'path'; path: string }
  | { kind: 'pull-request'; link: string };

const controlCharacter = /[\p{Cc}\p{Cf}]/u;
const isProjectId = Schema.is(projectIdSchema);
const isWorktreeId = Schema.is(worktreeIdSchema);

function absolutePath(value: string): boolean {
  return (
    value.length <= PATH_LENGTH &&
    value.startsWith('/') &&
    !value.includes('\\') &&
    !value.split('/').some((part) => part === '.' || part === '..')
  );
}

function shape(keys: readonly string[], expected: readonly string[]): boolean {
  return (
    keys.length === expected.length &&
    expected.every((key) => keys.includes(key))
  );
}

export function openLink(value: string): OpenLink | undefined {
  if (value.length > PATH_LENGTH * 2 || controlCharacter.test(value))
    return undefined;
  const url = URL.parse(value);
  if (url === null || !/^porcelain:\/\/open\/?\?[^#]*$/u.test(url.href))
    return undefined;
  const entries = [...url.searchParams.entries()];
  const keys = entries.map(([key]) => key);
  const values = new Map(entries);
  if (
    values.size !== entries.length ||
    entries.some(([, entry]) => entry === '' || controlCharacter.test(entry))
  )
    return undefined;
  const path = values.get('path');
  if (shape(keys, ['path']) && path !== undefined)
    return absolutePath(path) ? { kind: 'path', path } : undefined;
  const pull = values.get('prUrl');
  if (shape(keys, ['prUrl']) && pull !== undefined)
    return pull.startsWith('https://github.com/') && pull.length <= 2048
      ? { kind: 'pull-request', link: pull }
      : undefined;
  const projectId = values.get('project');
  const worktreeId = values.get('worktree');
  const number = values.get('pr');
  if (
    !(
      shape(keys, ['project', 'worktree']) ||
      shape(keys, ['project', 'worktree', 'pr'])
    ) ||
    !isProjectId(projectId) ||
    !isWorktreeId(worktreeId) ||
    (number !== undefined && !/^[1-9]\d{0,9}$/u.test(number))
  )
    return undefined;
  return {
    kind: 'worktree',
    target: {
      projectId,
      worktreeId,
      ...(number === undefined ? {} : { pullRequest: Number(number) }),
    },
  };
}
