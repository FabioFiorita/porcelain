import { randomUUID } from 'node:crypto';
import { expect } from 'vite-plus/test';
import { expectation, fingerprintOf, settledReceipt } from '../kit/reads.ts';
import { gitPath } from '../kit/requests.ts';
import { gitInterruptionTest as it } from '../kit/server-test.ts';

const ALTERNATES = '.git/objects/info/alternates';

it('an action that outlives its deadline ends interrupted and says it ran out of time', async ({
  session,
}) => {
  const path = session.fixture.readme.path;
  const expected = {
    ...(await expectation(session)),
    files: [{ path, fingerprint: await fingerprintOf(session, path) }],
  };
  await session.fifo(ALTERNATES);
  const requestId = randomUUID();
  await session.read(
    {
      method: 'POST',
      path: gitPath(session, '/actions'),
      body: {
        requestId,
        input: {
          action: 'commit',
          message: 'Stuck',
          paths: [path],
        },
        expected,
      },
    },
    202,
  );
  const settled = await settledReceipt(session, requestId);
  await session.remove(ALTERNATES);

  expect(settled.receipt).toMatchObject({
    requestId,
    state: 'interrupted',
    reason: 'DEADLINE_EXCEEDED',
  });
});
