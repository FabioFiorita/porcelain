import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { NodeServices } from '@effect/platform-node';
import { Effect, Layer } from 'effect';
import { expect, it } from 'vite-plus/test';
import { temporaryRoot } from '@porcelain/kernel/test-kit/temporary-root';
import type { ReviewClaim } from '@porcelain/walkthroughs/models';
import {
  ClaimChecker,
  WalkthroughModelReader,
} from '@porcelain/walkthroughs/ports';
import { cliClaimCheckerLayer } from './cli-claim-checker.ts';

const claim = (id: string): ReviewClaim => ({
  id,
  title: id,
  ships: true,
  facts: {
    added: 0,
    deleted: 0,
    moved: 0,
    edited: 1,
    linesAdded: 1,
    linesRemoved: 0,
  },
  parts: [],
  compare: [],
  watch: [],
});

it('refuses a check that leaves a claim out, so an unchecked claim never counts as one that holds', async ({
  onTestFinished,
}) => {
  const worktreePath = await mkdtemp(join(temporaryRoot, 'claim-checker-'));
  onTestFinished(() => rm(worktreePath, { recursive: true, force: true }));
  const command = join(worktreePath, 'checker');
  const verdicts = [
    { claim: 'calls', verdict: 'holds', note: 'Read end.ts.' },
    { claim: 'invented', verdict: 'holds', note: 'Read nothing.' },
  ];
  await writeFile(
    command,
    `#!/usr/bin/env node\nrequire('fs').readFileSync(0); console.log(JSON.stringify({type:'result',structured_output:${JSON.stringify({ verdicts })}}));`,
    { mode: 0o700 },
  );
  const check = (claims: readonly ReviewClaim[]) =>
    Effect.runPromise(
      Effect.gen(function* () {
        return yield* (yield* ClaimChecker).check({
          writer: {
            provider: 'claude',
            model: 'claude-opus-5-5',
            effort: 'high',
          },
          worktreePath,
          mergeBaseOid: 'a'.repeat(40),
          headOid: 'b'.repeat(40),
          claims,
        });
      }).pipe(
        Effect.provide(
          cliClaimCheckerLayer({
            processGroup: { lingerMs: 20, cleanupMs: 1000, pollMs: 5 },
            command,
          }).pipe(
            Layer.provide(NodeServices.layer),
            Layer.provide(
              Layer.succeed(WalkthroughModelReader, {
                read: () =>
                  Effect.succeed([
                    {
                      provider: 'claude',
                      model: 'claude-opus-5-5',
                      label: 'Opus',
                      efforts: ['high'],
                      defaultEffort: 'high',
                    },
                  ]),
              }),
            ),
          ),
        ),
      ),
    );

  await expect(check([claim('calls')])).resolves.toEqual([verdicts[0]]);
  await expect(check([claim('calls'), claim('memory')])).rejects.toMatchObject({
    kind: 'unusable_output',
  });
});
