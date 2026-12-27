import { temporaryRoot } from '@porcelain/kernel/test-kit/temporary-root';
import { Effect } from 'effect';
import { NodeServices } from '@effect/platform-node';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';
import { readBlob } from './read-blob.ts';
import { gitLimits } from '../../../spec/fixtures/git-limits.ts';

const TEXT = 'stored\n';
let checkout: string;
let oid: string;

beforeEach(() => {
  checkout = mkdtempSync(join(temporaryRoot, 'porcelain-blob-'));
  execFileSync('git', ['init', '-q', checkout]);
  oid = stored(['hash-object', '-w', '--stdin'], TEXT);
});

afterEach(() => {
  rmSync(checkout, { recursive: true, force: true });
});

describe('readBlob', () => {
  it('reads a blob by its id up to the limit, and refuses one byte more', async () => {
    expect(await read(oid, TEXT.length)).toEqual({
      kind: 'bytes',
      bytes: Buffer.from(TEXT),
    });
    expect(await read(oid, TEXT.length - 1)).toEqual({ kind: 'too-large' });
  });

  it('answers missing for an id the repository does not hold, or that is not a file', async () => {
    const tree = stored(['mktree'], `100644 blob ${oid}\tREADME.md\n`);
    expect(await read('a'.repeat(40), 100)).toEqual({ kind: 'missing' });
    expect(await read(tree, 100)).toEqual({ kind: 'missing' });
  });
});

function stored(args: string[], input: string) {
  return execFileSync('git', ['-C', checkout, ...args], { input })
    .toString()
    .trim();
}

function read(id: string, maxBytes: number) {
  return Effect.runPromise(
    readBlob({ path: checkout }, { oid: id, maxBytes }, gitLimits).pipe(
      Effect.provide(NodeServices.layer),
    ),
  );
}
