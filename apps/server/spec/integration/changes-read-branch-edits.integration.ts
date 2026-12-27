import * as Schema from 'effect/Schema';
import { readBranchEditsResponseSchema } from '@porcelain/contracts/changes';
import { expect } from 'vite-plus/test';
import { worktreePath } from '../kit/requests.ts';
import { test } from '../kit/server-test.ts';
import { record } from '../kit/session.ts';

const body = (name: string) =>
  Array.from(
    { length: 14 },
    (_, line) => `export const ${name}${line} = ${line};`,
  )
    .join('\n')
    .concat('\n');

const indented = (text: string) => text.replaceAll(/^(?=.)/gmu, '  ');

test('the branch edits say what happened to each file, not only that it changed', async ({
  session,
}) => {
  const commit = async (message: string) => {
    await session.git('add', '-A');
    await session.git('commit', '-m', message);
  };
  await session.writeFile('moved.ts', body('moved'));
  await session.writeFile('rewrapped.ts', body('rewrapped'));
  await session.writeFile('uses.ts', "import { a } from './moved';\na();\n");
  for (const name of ['one', 'two', 'three'])
    await session.writeFile(`${name}.ts`, `start();\n// ${name}\n`);
  await session.writeFile(
    'old.spec.ts',
    "it('keeps the answer', () => {});\nit('waits for the call', () => {});\n",
  );
  await commit('Before');
  await session.git('switch', '-c', 'feature');
  await session.rename('moved.ts', 'room.ts');
  await session.remove('rewrapped.ts');
  await session.writeFile(
    'wrapped.ts',
    `export function wrapped() {\n${indented(body('rewrapped'))}}\n`,
  );
  await session.writeFile('uses.ts', "import { a } from './room';\na();\n");
  for (const name of ['one', 'two', 'three'])
    await session.writeFile(`${name}.ts`, `begin();\n// ${name}\n`);
  await session.remove('old.spec.ts');
  await session.writeFile(
    'new.spec.ts',
    "it('keeps the answer', () => {});\nit('hangs up', () => {});\n",
  );
  await commit('After');

  const response = await session.send({
    method: 'GET',
    path: worktreePath(session, '/branch-changes/edits'),
  });

  expect(response.status).toBe(200);
  const answer = Schema.decodeUnknownSync(readBranchEditsResponseSchema)(
    record(response.body),
  );
  const files = new Map(answer.files.map((file) => [file.path, file]));
  expect(files.get('room.ts')?.edit).toBe('none');
  expect(files.get('uses.ts')?.edit).toBe('imports');
  expect(files.get('one.ts')?.edit).toBe('repeated');
  expect(files.get('wrapped.ts')).toMatchObject({
    edit: 'edited',
    origin: { path: 'rewrapped.ts', lines: 14 },
  });
  expect(files.get('old.spec.ts')?.removedTests).toEqual([
    { name: 'keeps the answer', nowIn: 'new.spec.ts' },
    { name: 'waits for the call' },
  ]);
  expect(files.get('new.spec.ts')?.addedTests).toBe(2);
});
