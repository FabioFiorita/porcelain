import { describe, expect, it } from 'vite-plus/test';
import { processFailure } from './parse-process-result.ts';

const finished = {
  stdout: Buffer.alloc(0),
  stderr: Buffer.alloc(0),
  exitCode: 0,
  started: true,
  interrupted: false,
  descendantsStopped: true,
};

describe('processFailure', () => {
  it('reports a refusal with what Git said', () => {
    expect(
      processFailure({
        ...finished,
        exitCode: 1,
        stderr: Buffer.from('error: pathspec did not match\n'),
      }),
    ).toEqual({
      state: 'rejected',
      reason: 'GIT_REJECTED',
      message: 'error: pathspec did not match',
      refreshRequired: true,
    });
  });

  it('leaves out progress lines and colours', () => {
    expect(
      processFailure({
        ...finished,
        exitCode: 1,
        stderr: Buffer.from(
          [
            'Enumerating objects: 5, done.',
            'Counting objects:  20% (1/5)\rCounting objects: 100% (5/5), done.',
            'Delta compression using up to 16 threads',
            'Total 3 (delta 0), reused 0 (delta 0), pack-reused 0',
            'remote: Resolving deltas: 100% (1/1), completed with 1 local object.',
            'remote: \u001b[31mBranch is protected\u001b[0m        ',
            "error: failed to push some refs to 'origin'",
            '',
          ].join('\n'),
        ),
      })?.message,
    ).toBe(
      "remote: Branch is protected\nerror: failed to push some refs to 'origin'",
    );
  });

  it('treats an interrupted or unfinished process as an unknown outcome', () => {
    expect([
      processFailure({ ...finished, interrupted: true }),
      processFailure({ ...finished, exitCode: null }),
    ]).toEqual([
      {
        state: 'indeterminate',
        reason: 'OUTCOME_UNKNOWN',
        refreshRequired: true,
      },
      {
        state: 'indeterminate',
        reason: 'OUTCOME_UNKNOWN',
        refreshRequired: true,
      },
    ]);
  });

  it('flags a process group that could not be confirmed stopped', () => {
    expect(
      processFailure({ ...finished, descendantsStopped: false }),
    ).toMatchObject({ reason: 'PROCESS_GROUP_UNCONFIRMED' });
  });

  it('asks for no refresh when Git never started', () => {
    expect(
      processFailure({ ...finished, started: false, exitCode: 128 }),
    ).toMatchObject({ refreshRequired: false });
  });
});
