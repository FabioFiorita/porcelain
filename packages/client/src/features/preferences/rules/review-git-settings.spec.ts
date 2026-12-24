import { expect, it } from 'vite-plus/test';
import { ConnectionError } from '../../../shared/api/connection-error.ts';
import {
  confirmedReviewGitSettings,
  reviewGitSettingsBlock,
  reviewGitSettingsSaveMessage,
  reviewGitSettingsView,
  shownReviewGitSettings,
  supportingFilesApart,
} from './review-git-settings.ts';

const settings = {
  pullStrategy: 'rebase',
  collapseSpecs: false,
  archiveDeleteWorktree: false,
  archiveDeleteLocalBranch: true,
  archiveDeleteRemoteBranch: true,
} as const;
const saved = { revision: 3, settings } as const;
const offline = new ConnectionError({ message: 'The computer is offline.' });
const unreadable =
  'Changes & Git settings could not be read. The computer is offline.';

it.each([
  {
    state: 'still reading',
    read: { confirmed: undefined, failure: undefined },
    view: { kind: 'reading' },
    usable: undefined,
    block: 'Reading Changes & Git settings for this computer…',
    apart: true,
    shown: undefined,
  },
  {
    state: 'an unreachable computer never read',
    read: { confirmed: undefined, failure: { error: offline } },
    view: { kind: 'unreadable', message: unreadable },
    usable: undefined,
    block: unreadable,
    apart: true,
    shown: undefined,
  },
  {
    state: 'confirmed settings',
    read: { confirmed: saved, failure: undefined },
    view: { kind: 'ready', ...saved, unreadable: undefined },
    usable: settings,
    block: undefined,
    apart: false,
    shown: settings,
  },
  {
    state: 'confirmed settings that could not be read again',
    read: { confirmed: saved, failure: { error: offline } },
    view: { kind: 'ready', ...saved, unreadable },
    usable: undefined,
    block: unreadable,
    apart: false,
    shown: settings,
  },
] as const)(
  '$state: keeps operations to confirmed settings and explains the rest',
  ({ read, view, usable, block, apart, shown }) => {
    const computed = reviewGitSettingsView(read);
    expect(computed).toEqual(view);
    expect(confirmedReviewGitSettings(computed)).toEqual(usable);
    expect(reviewGitSettingsBlock(computed)).toBe(block);
    expect(supportingFilesApart(computed)).toBe(apart);
    expect(shownReviewGitSettings(computed)).toEqual(shown);
  },
);

it('explains a refused save with the computer’s reason', () => {
  expect(
    reviewGitSettingsSaveMessage(
      new Error(
        'An owner must trust this device on the computer that runs Porcelain before it can change Changes & Git settings',
      ),
    ),
  ).toBe(
    'An owner must trust this device on the computer that runs Porcelain before it can change Changes & Git settings',
  );
  expect(reviewGitSettingsSaveMessage(undefined)).toBe(
    'Changes & Git settings could not be saved. Try again.',
  );
});
