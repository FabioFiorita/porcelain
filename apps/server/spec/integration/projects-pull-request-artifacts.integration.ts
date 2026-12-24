import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect } from 'vite-plus/test';
import { read } from '../kit/requests.ts';
import { test } from '../kit/server-test.ts';
import { record, text } from '../kit/session.ts';

const HEAD = 'a'.repeat(40);
const IMAGE = '516ec988-4300-4375-80f4-aaca32010d98';
const ATTACHMENT = `https://github.com/user-attachments/assets/${IMAGE}`;
const SIGNED = `https://private-user-images.githubusercontent.com/1/2-${IMAGE}.png?jwt=signed`;

test('lists the artifacts of a pull request for every commit and reads one at a time', async ({
  session,
  server,
}) => {
  const manifest = record(
    JSON.parse(await readFile(server.manifestPath, 'utf8')),
  );
  const modePath = join(session.projectHome, 'artifacts-mode');
  await writeFile(modePath, 'ok');
  await writeFile(
    join(text(manifest.bin), 'gh'),
    `#!${process.execPath}
import fs from 'node:fs';
const args = process.argv.slice(2);
const mode = fs.readFileSync(${JSON.stringify(modePath)}, 'utf8');
const endpoint = args.find(arg => arg.startsWith('repos/')) ?? '';
const refuse = (line) => { fs.writeSync(2, line + '\\n'); process.exit(1); };
const row = (number, name, type, commit_oid) => ({ number, name, type, commit_oid, updated_at: '2026-12-23T10:00:00Z', updated_by_actor: { login: 'octo' } });
if (args[0] === 'auth' && args[1] === 'status') console.log(JSON.stringify(['fixture']));
else if (args[0] === 'auth') console.log('fixture-token');
else if (endpoint === 'repos/fixture/project') console.log('{}');
else if (mode === 'off') refuse('gh: Not Found (HTTP 404)');
else if (mode === 'limited') refuse('gh: API rate limit exceeded (HTTP 403)');
else if (endpoint.endsWith('/pulls/7/artifacts?commit_oid=all&per_page=100')) console.log(JSON.stringify([row(1, 'report', 'generic', ${JSON.stringify(HEAD)}), row(2, 'page', 'embedded_html', null), { ...row(3, 'later', 'something_new', null), updated_by_actor: null }]));
else if (endpoint.includes('/pulls/7/artifacts/1?')) console.log(JSON.stringify({ type: 'generic', body: '![Shot](${ATTACHMENT})' }));
else if (endpoint.includes('/pulls/7/artifacts/2?')) console.log(JSON.stringify({ type: 'embedded_html', body: '<img src="${ATTACHMENT}">' }));
else if (endpoint.includes('/pulls/7/artifacts/3?')) process.stdout.write('x'.repeat(9 * 1024 * 1024));
else if (args[0] === 'api' && args.includes('markdown')) {
  const input = JSON.parse(fs.readFileSync(0, 'utf8'));
  if (input.context !== 'fixture/project') refuse('gh: Unexpected (HTTP 422)');
  console.log('<p><img src="${SIGNED}"></p>');
} else if (endpoint.includes('/artifacts/')) refuse('gh: Not Found (HTTP 404)');
else console.log('{}');
`,
    { mode: 0o755 },
  );
  await session.git(
    'remote',
    'add',
    'origin',
    'https://github.com/fixture/project.git',
  );
  const path = `/api/projects/${session.projectId}/pull-requests/7/artifacts`;
  const list = () => read(session, { method: 'GET', path });
  const artifact = (number: number) =>
    read(session, { method: 'GET', path: `${path}/${number}` });

  const updated = { author: 'octo', updatedAt: '2026-12-23T10:00:00Z' };
  expect(await list()).toEqual({
    kind: 'available',
    artifacts: [
      {
        number: 1,
        name: 'report',
        kind: 'markdown',
        headSha: HEAD,
        ...updated,
      },
      { number: 2, name: 'page', kind: 'html', ...updated },
      {
        number: 3,
        name: 'later',
        kind: 'other',
        updatedAt: updated.updatedAt,
      },
    ],
  });
  expect(await artifact(1)).toEqual({
    kind: 'available',
    body: `![Shot](${SIGNED})`,
  });
  expect(await artifact(2)).toEqual({
    kind: 'available',
    body: `<img src="${ATTACHMENT}">`,
  });
  expect(await artifact(3)).toEqual({
    kind: 'unavailable',
    reason: 'artifact-too-large',
  });
  expect(await artifact(4)).toEqual({
    kind: 'unavailable',
    reason: 'artifact-missing',
  });
  await writeFile(modePath, 'off');
  expect(await list()).toEqual({ kind: 'available', artifacts: [] });
  await writeFile(modePath, 'limited');
  expect(await list()).toEqual({
    kind: 'unavailable',
    reason: 'rate-limited',
  });
});
