import type {
  DesktopBridge,
  DesktopAppUpdateState,
} from '@porcelain/contracts/desktop';
import type { Page } from '@playwright/test';

export type UpdateFixture = {
  publish: (state: DesktopAppUpdateState) => void;
  answer: () => void;
  finish: (state: DesktopAppUpdateState) => void;
  refuseNext: () => void;
  checks: number;
  ready: string[];
};

declare const window: {
  porcelainDesktop: DesktopBridge;
  updateFixture: UpdateFixture;
};

export function liveAddressOf(page: string) {
  return `${new URL(page).origin.replace(/^http/u, 'ws')}/api/live`;
}

export async function updateFeed(
  page: Page,
  enabled: boolean,
  liveAddress = '',
) {
  const bridgeConfiguration = { enabled, liveAddress };
  await page.addInitScript(({ enabled, liveAddress }) => {
    let state: DesktopAppUpdateState = enabled
      ? { status: 'idle' }
      : { status: 'unavailable' };
    const listeners = new Set<(state: DesktopAppUpdateState) => void>();
    const publish = (next: DesktopAppUpdateState) => {
      state = next;
      for (const listener of listeners) listener(next);
    };
    let checked: (() => void) | undefined;
    let refused = false;
    window.updateFixture = {
      checks: 0,
      ready: [],
      publish,
      answer: () => {
        checked?.();
        checked = undefined;
      },
      finish: (next) => {
        publish(next);
        window.updateFixture.answer();
      },
      refuseNext: () => {
        refused = true;
      },
    };
    window.porcelainDesktop = {
      appUpdate: {
        enabled: () => enabled,
        current: () => '0.65.4',
        check: () => {
          window.updateFixture.checks += 1;
          if (refused) {
            refused = false;
            return Promise.reject(new Error('The main process is gone'));
          }
          if (
            state.status === 'downloading' ||
            state.status === 'ready' ||
            state.status === 'installing'
          )
            return Promise.resolve();
          publish({ status: 'checking' });
          if (window.updateFixture.checks === 1) {
            publish(enabled ? { status: 'idle' } : { status: 'unavailable' });
            return Promise.resolve();
          }
          return new Promise<void>((resolve) => {
            checked = resolve;
          });
        },
        install: async () => {
          if (state.status === 'available')
            publish({ status: 'downloading', version: state.version });
        },
        onState: (receive) => {
          listeners.add(receive);
          receive(state);
          return () => {
            listeners.delete(receive);
          };
        },
      },
      pickProjectFolder: async () => null,
      credentials: {
        read: async () => ({ status: 'empty' }),
        write: async () => undefined,
        clear: async () => undefined,
      },
      liveAddress: () => liveAddress,
      isFullscreen: () => false,
      onFullscreen: () => () => undefined,
      onPowerState: () => () => undefined,
      onAction: () => () => undefined,
      onOpen: () => () => undefined,
      walkthroughReady: (route) => {
        window.updateFixture.ready.push(route);
      },
      setAppearance: () => undefined,
    };
  }, bridgeConfiguration);
}

export function observeServiceUpdatePosts(page: Page) {
  let posts = 0;
  page.on('request', (request) => {
    if (
      request.method() === 'POST' &&
      new URL(request.url()).pathname === '/api/service/update'
    )
      posts += 1;
  });
  return () => posts;
}
