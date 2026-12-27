import { ENVIRONMENT_PROTOCOL } from '@porcelain/contracts/shared';
import { Clock, Layer, ManagedRuntime } from 'effect';
import { TestClock } from 'effect/testing';
import { afterAll, beforeAll, expect, it } from 'vite-plus/test';
import { clientFixtures } from '../../../../spec/kit/client-fixture.ts';
import { liveSessionState } from '../../live/store.ts';
import { reconnectNoticeRuntime } from '../store/status.ts';
import { localConnectionNotice, localWritable } from './local-connection.ts';

const create = clientFixtures();
const runtime = ManagedRuntime.make(TestClock.layer());
beforeAll(async () => {
  const clock = await runtime.runPromise(Clock.Clock);
  reconnectNoticeRuntime.addGlobalLayer(Layer.succeed(Clock.Clock, clock));
});
afterAll(() => runtime.dispose());

function fixture() {
  let version = '1.0.0';
  let environmentReads = 0;
  const subject = create(() => {
    environmentReads += 1;
    return Promise.resolve(
      Response.json({
        environmentId: 'environment',
        name: 'Computer',
        version,
        protocol: ENVIRONMENT_PROTOCOL,
      }),
    );
  });
  const state = liveSessionState();
  const connection = {
    ...subject.connection,
    liveUpdates: {
      state,
      retry: () => undefined,
      observeRevision: () => undefined,
      connect: () => {
        throw new Error('Reading the notice must not own a live session');
      },
    },
  };
  const notice = localConnectionNotice(connection);
  const writable = localWritable(connection);
  subject.registry.mount(notice);
  subject.registry.mount(writable);
  return {
    state,
    notice: () => subject.registry.get(notice),
    writable: () => subject.registry.get(writable),
    advance: (ms: number) => runtime.runPromise(TestClock.adjust(ms)),
    environmentReads: () => environmentReads,
    updateServer: () => {
      version = '1.1.0';
    },
  };
}

it('says the server stopped answering after two seconds and holds writes until it is back', async () => {
  const subject = fixture();
  subject.state.set('connected');
  subject.state.set('reconnecting');
  await subject.advance(1_999);
  expect([subject.notice(), subject.writable()]).toEqual([undefined, true]);
  await subject.advance(1);
  expect([subject.notice(), subject.writable()]).toEqual([
    'reconnecting',
    false,
  ]);
  subject.state.set('connected');
  expect([subject.notice(), subject.writable()]).toEqual([undefined, true]);
});

it('keeps writes when only live updates never connected', async () => {
  const subject = fixture();
  subject.state.set('unavailable');
  await subject.advance(2_000);
  expect([subject.notice(), subject.writable()]).toEqual([
    'reconnecting',
    true,
  ]);
});

it('offers a reload once the server comes back as another version, not when it only restarts', async () => {
  const subject = fixture();
  subject.state.set('connected');
  await expect.poll(() => subject.environmentReads()).toBe(1);
  subject.state.set('reconnecting');
  subject.state.set('connected');
  await expect.poll(() => subject.environmentReads()).toBe(2);
  expect(subject.notice()).toBeUndefined();
  subject.updateServer();
  subject.state.set('reconnecting');
  subject.state.set('connected');
  await expect.poll(() => subject.notice()).toBe('updated');
});
