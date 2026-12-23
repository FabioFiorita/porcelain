import { DeviceStore, ReviewGitSettingsStore } from '@porcelain/access/ports';
import type {
  SaveReviewGitSettingsInput,
  StoredDevice,
} from '@porcelain/access/models';
import { Effect } from 'effect';
import { describe, expect, it } from 'vite-plus/test';
import { InMemoryDeviceStore } from '../../spec/fakes/in-memory-device-store.ts';
import { InMemoryReviewGitSettingsStore } from '../../spec/fakes/in-memory-review-git-settings-store.ts';
import { SaveReviewGitSettingsService } from './save-review-git-settings-service.ts';

function device(id: string, extra: Partial<StoredDevice> = {}): StoredDevice {
  return {
    id,
    label: `Device ${id}`,
    platform: 'iOS',
    createdAt: '2026-10-20T10:00:00.000Z',
    lastSeenAt: '2026-10-25T09:00:00.000Z',
    route: 'lan',
    secretHash: `hash-${id}`,
    ...extra,
  };
}

function setup(...paired: StoredDevice[]) {
  const devices = new InMemoryDeviceStore();
  paired.forEach((entry) => devices.add(entry));
  const settings = new InMemoryReviewGitSettingsStore();
  const service = Effect.runSync(
    SaveReviewGitSettingsService.pipe(
      Effect.provide(SaveReviewGitSettingsService.layer),
      Effect.provideService(DeviceStore, devices),
      Effect.provideService(ReviewGitSettingsStore, settings),
    ),
  );
  return {
    settings,
    save: (input: SaveReviewGitSettingsInput) =>
      Effect.runSync(service.execute(input)),
    refusal: (input: SaveReviewGitSettingsInput) =>
      Effect.runSync(Effect.flip(service.execute(input)))._tag,
  };
}

const owner = { viewer: { kind: 'owner' as const }, local: false };
const from = (deviceId: string, local = false) => ({
  viewer: { kind: 'device' as const, deviceId },
  local,
});

describe('SaveReviewGitSettingsService', () => {
  it('starts a new computer from the defaults, which never delete a remote branch', () => {
    const { save, settings } = setup();
    const changed = {
      revision: 1,
      settings: {
        pullStrategy: 'rebase',
        collapseSpecs: true,
        archiveDeleteWorktree: true,
        archiveDeleteLocalBranch: true,
        archiveDeleteRemoteBranch: false,
      },
    };
    expect(save({ ...owner, change: { pullStrategy: 'rebase' } })).toEqual(
      changed,
    );
    expect(Effect.runSync(settings.read())).toEqual(changed);
  });

  it('keeps both changes when two devices change different settings', () => {
    const { save } = setup(
      device('phone', { trusted: true }),
      device('tablet', { trusted: true }),
    );
    save({ ...from('phone'), change: { pullStrategy: 'rebase' } });
    expect(
      save({ ...from('tablet'), change: { archiveDeleteWorktree: false } }),
    ).toMatchObject({
      revision: 2,
      settings: { pullStrategy: 'rebase', archiveDeleteWorktree: false },
    });
  });

  it('keeps the last change when two devices change the same setting', () => {
    const { save } = setup();
    save({ ...owner, change: { collapseSpecs: false } });
    expect(save({ ...owner, change: { collapseSpecs: true } })).toMatchObject({
      revision: 2,
      settings: { collapseSpecs: true },
    });
  });

  it.for([
    { name: 'an untrusted device', paired: [device('phone')] },
    {
      name: 'a revoked trusted device',
      paired: [
        device('phone', {
          trusted: true,
          revokedAt: '2026-10-25T10:00:00.000Z',
        }),
      ],
    },
    { name: 'an unknown device', paired: [] },
  ])('refuses $name asking from another computer', ({ paired }) => {
    const { refusal, settings } = setup(...paired);
    expect(
      refusal({
        ...from('phone'),
        change: { archiveDeleteRemoteBranch: true },
      }),
    ).toBe('ReviewGitSettingsTrustRequiredError');
    expect(Effect.runSync(settings.read())).toBeUndefined();
  });

  it('lets an untrusted device save when it asks from this computer', () => {
    const { save } = setup(device('browser', { route: 'loopback' }));
    expect(
      save({ ...from('browser', true), change: { collapseSpecs: false } }),
    ).toMatchObject({ revision: 1, settings: { collapseSpecs: false } });
  });
});
