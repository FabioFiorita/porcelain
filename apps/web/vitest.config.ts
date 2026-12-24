import { availableParallelism } from 'node:os';
import { playwright } from 'vite-plus/test/browser-playwright';
import { defineConfig } from 'vite-plus';
import { hostCommands, serverProxy } from './spec/integration/host.ts';
import web from './vite.config.ts';
import { BrowserShardSequencer } from './spec/kit/browser-shards.ts';

export default defineConfig({
  ...web,
  root: import.meta.dirname,
  optimizeDeps: {
    ...web.optimizeDeps,
    include: [
      ...(web.optimizeDeps?.include ?? []),
      '@ui-sdk/react/alert-dialog',
      '@ui-sdk/react/avatar',
      '@ui-sdk/react/button',
      '@ui-sdk/react/checkbox',
      '@ui-sdk/react/collapsible',
      '@ui-sdk/react/command',
      '@ui-sdk/react/dialog',
      '@ui-sdk/react/input',
      '@ui-sdk/react/menu',
      '@ui-sdk/react/popover',
      '@ui-sdk/react/primitive',
      '@ui-sdk/react/radio',
      '@ui-sdk/react/scroll-area',
      '@ui-sdk/react/select',
      '@ui-sdk/react/switch',
      '@ui-sdk/react/tabs',
      '@ui-sdk/react/toast',
      '@ui-sdk/react/tooltip',
    ],
  },
  server: { ...web.server, proxy: serverProxy },
  test: {
    name: 'integration',
    include: ['spec/integration/*.test.tsx'],
    globalSetup: ['spec/integration/host.ts'],
    allowOnly: false,
    passWithNoTests: false,
    maxWorkers: Math.max(
      1,
      Math.min(4, Math.floor(availableParallelism() / 4)),
    ),
    retry: 0,
    sequence: { sequencer: BrowserShardSequencer },
    attachmentsDir: 'test-results/integration/attachments',
    expect: { requireAssertions: true, poll: { timeout: 10_000 } },
    browser: {
      enabled: true,
      provider: playwright(),
      headless: true,
      trace: 'retain-on-failure',
      screenshotDirectory: 'test-results/integration/screenshots',
      instances: [
        {
          browser: 'chromium',
          viewport: { width: 414, height: 896 },
        },
      ],
      commands: hostCommands,
    },
  },
});
