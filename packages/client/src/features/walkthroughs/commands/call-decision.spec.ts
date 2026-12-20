import { expect, it } from 'vite-plus/test';
import { clientFixtures } from '../../../../spec/kit/client-fixture.ts';
import {
  decideWalkthroughCall,
  walkthroughCallDecision,
} from './call-decision.ts';

const create = clientFixtures();
const scope = { projectId: 'project', worktreeId: 'f'.repeat(32) };
const route = `/api/worktrees/${scope.worktreeId}/walkthrough/run`;

const conversations = (decisions: readonly object[]) =>
  Response.json({
    runId: 'run',
    pullRequestNumber: null,
    conversations: [],
    decisions,
  });

const kept = {
  step: 1,
  call: 0,
  option: 'Keep it local',
  decidedBy: { kind: 'owner' },
  decidedAt: '2026-11-25T10:00:00.000Z',
};

it('records a decision on its call and explains a refusal on that call only', async () => {
  let decisions: readonly object[] = [];
  const refused = Promise.withResolvers<Response>();
  let refuse = false;
  const { connection, registry } = create(async (target, init) => {
    const path = new URL(target, 'http://porcelain.test').pathname;
    if (init?.method === 'PUT') {
      if (refuse) return refused.promise;
      if (path === `${route}/calls/1/0/decision`) decisions = [kept];
      return conversations(decisions);
    }
    return conversations(decisions);
  });
  const first = { connection, scope, runId: 'run', step: 1, call: 0 };
  const second = { ...first, call: 1 };
  const stopFirst = registry.mount(walkthroughCallDecision(first));
  const stopSecond = registry.mount(walkthroughCallDecision(second));
  try {
    await expect
      .poll(() => registry.get(walkthroughCallDecision(first)))
      .toEqual({
        decision: undefined,
        ready: true,
        pending: false,
        failure: undefined,
      });
    registry.set(decideWalkthroughCall(first), {
      decided: true,
      option: 'Keep it local',
    });
    await expect
      .poll(() => registry.get(walkthroughCallDecision(first)).decision)
      .toEqual(kept);
    refuse = true;
    registry.set(decideWalkthroughCall(first), { decided: false });
    await expect
      .poll(() => registry.get(walkthroughCallDecision(first)))
      .toMatchObject({ pending: true, decision: undefined });
    refused.resolve(
      Response.json(
        { statusCode: 404, error: 'Not Found', message: 'The call is gone.' },
        { status: 404 },
      ),
    );
    await expect
      .poll(() => registry.get(walkthroughCallDecision(first)))
      .toMatchObject({
        pending: false,
        decision: kept,
        failure: 'The call is gone.',
      });
    expect(registry.get(walkthroughCallDecision(second))).toEqual({
      decision: undefined,
      ready: true,
      pending: false,
      failure: undefined,
    });
  } finally {
    refused.resolve(conversations(decisions));
    stopFirst();
    stopSecond();
  }
});

it('says the decisions could not be read and keeps the call undecidable', async () => {
  const { connection, registry } = create(() =>
    Promise.resolve(new Response('', { status: 500 })),
  );
  const target = { connection, scope, runId: 'run', step: 1, call: 0 };
  const stop = registry.mount(walkthroughCallDecision(target));
  try {
    await expect
      .poll(() => registry.get(walkthroughCallDecision(target)))
      .toEqual({
        decision: undefined,
        ready: false,
        pending: false,
        failure: 'Decisions could not be read.',
      });
  } finally {
    stop();
  }
});
