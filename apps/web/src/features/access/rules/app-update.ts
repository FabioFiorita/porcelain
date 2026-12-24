import type { DesktopAppUpdateState } from '@porcelain/contracts/desktop';

export type AppUpdateState = DesktopAppUpdateState;

export function appUpdateProgress(state: AppUpdateState): string | undefined {
  switch (state.status) {
    case 'downloading':
      return `Downloading ${state.version}…`;
    case 'installing':
      return `Installing ${state.version}; the app restarts in a moment.`;
    default:
      return undefined;
  }
}

export function noUpdateMessage(state: AppUpdateState): string {
  return state.status === 'unavailable'
    ? 'This build updates by reinstalling; there is no update feed yet.'
    : 'Up to date';
}
