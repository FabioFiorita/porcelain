import { expect } from 'vite-plus/test';
import {
  checkTrialAdmission,
  failTrialBind,
  closeStartedApplication,
  failOwnerStartup,
  interruptApplicationStartup,
} from '../kit/application-start.ts';
import { test } from '../kit/server-test.ts';

const closedEvents = [
  'job-started',
  'job-stopping',
  'job-stopped',
  'components',
  'persistence',
];

test('the application owns network and private Unix listeners and concurrent closes wait for jobs and persistence', async () => {
  expect(await closeStartedApplication()).toEqual({
    networkBody: 'network',
    ownerBody: 'owner',
    ownerMode: 0o600,
    duringDrain: {
      firstPending: true,
      secondPending: true,
      networkListening: false,
      ownerListening: false,
      events: ['job-started', 'job-stopping'],
    },
    events: closedEvents,
    locked: false,
  });
});

test('an owner startup failure releases both listeners, started jobs, persistence and the directory lock', async () => {
  expect(await failOwnerStartup()).toEqual({
    failure: 'Owner routes failed',
    networkListening: false,
    ownerListening: false,
    events: closedEvents,
    locked: false,
  });
});

test('native startup interruption drains acquired jobs, persistence and the directory lock', async () => {
  expect(await interruptApplicationStartup()).toEqual({
    interrupted: true,
    networkListening: false,
    ownerListening: false,
    events: closedEvents,
    locked: false,
  });
});

test('the replacement admits requests and starts jobs only after recording cutover', async () => {
  const result = await checkTrialAdmission();
  expect(result).toMatchObject({
    phase: 'committing',
    before: {
      write: 503,
      owner: 503,
      jobs: ['trial migrated'],
      journal: { installed: { version: '1.0.0' }, target: '2.0.0' },
    },
    after: {
      write: 200,
      body: 'accepted',
      owner: 200,
      jobs: ['trial migrated', 'job-started'],
      journal: { healthy: true, target: '2.0.0' },
    },
  });
  expect(result.before?.journal).not.toHaveProperty('healthy');
});

test('the replacement unwinds its SQLite changes when the port is already occupied', async () => {
  expect(await failTrialBind()).toEqual({
    failed: true,
    migrated: true,
    previous: [{ migration_id: 20 }],
    occupied: true,
    locked: false,
  });
});
