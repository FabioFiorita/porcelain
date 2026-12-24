import type { ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect } from 'vite-plus/test';
import { page } from 'vite-plus/test/browser';
import { DemoControls } from '../../src/features/access';
import { WorktreesScreen } from '../../src/features/projects';
import { RootLayout } from '../../src/shell/root-layout';
import { forgetClipboard } from '../native/expo-clipboard';
import { openRoute } from '../native/expo-router';
import { resetDemoAnswers } from '../native/demo-transport';

type Route = Parameters<typeof openRoute>[0];

export const demoComputer = '83d90de8-793b-4f8c-ae11-b091581c9537';
export const demoWorkspace = JSON.stringify([
  demoComputer,
  'f5dd81bf-c039-4345-927a-e55315a50029',
  '9e939510f914ca5886ccab463c94166f',
]);

export function usePhoneScreen() {
  const state: { root?: Root; container?: HTMLDivElement } = {};

  beforeEach(() => {
    forgetClipboard();
    resetDemoAnswers();
    openRoute({});
    state.container = document.createElement('div');
    document.body.append(state.container);
    state.root = createRoot(state.container);
  });

  function restart() {
    state.root?.unmount();
    if (state.container) state.root = createRoot(state.container);
  }

  afterEach(() => {
    state.root?.unmount();
    state.container?.remove();
    for (const dialog of document.querySelectorAll('[role="alertdialog"]'))
      dialog.remove();
  });

  function render(screen: ReactNode) {
    state.root?.render(<RootLayout>{screen}</RootLayout>);
  }

  async function demo(choice: 'demo' | 'no computer') {
    render(<DemoControls />);
    const start = page.getByRole('button', { name: 'Try the demo' });
    const exit = page.getByRole('button', { name: 'Exit demo' });
    await expect.element(start.or(exit)).toBeVisible();
    if (exit.query()) await exit.click();
    await expect.element(start).toBeVisible();
    if (choice === 'no computer') return;
    await start.click();
    await expect.element(exit).toBeVisible();
  }

  async function openDemoWorktree() {
    render(<WorktreesScreen />);
    const worktree = page.getByRole('button', {
      name: /^A warmer welcome for every visitor, feat\/welcome-message/,
    });
    await worktree.getByText('Hello Garden', { exact: true }).click();
    await expect.element(worktree).toHaveAttribute('aria-selected', 'true');
  }

  return {
    restart,
    show: async (
      screen: ReactNode,
      {
        computer = 'demo worktree',
        route = {},
      }: {
        computer?: 'demo worktree' | 'demo' | 'no computer' | 'kept';
        route?: Route;
      } = {},
    ) => {
      if (computer !== 'kept')
        await demo(computer === 'no computer' ? computer : 'demo');
      if (computer === 'demo worktree') await openDemoWorktree();
      openRoute(route);
      render(screen);
    },
  };
}
