import type { BrowserContext, Page } from '@playwright/test';
import { Option, Schema } from 'effect';
import { liveSubscriptionSchema } from '@porcelain/contracts/access';
import {
  browserNetwork,
  type RoutedRequest,
} from '@porcelain/server/kit/browser-network';

const pathOf = (request: RoutedRequest) => new URL(request.url()).pathname;

const requestId = Schema.Union([Schema.String, Schema.Number]);
const followFrame = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Union([
      Schema.Struct({
        _tag: Schema.Literal('Request'),
        tag: Schema.Literal('follow'),
        id: requestId,
        payload: liveSubscriptionSchema,
      }),
      Schema.Struct({
        _tag: Schema.Literal('Exit'),
        requestId,
        exit: Schema.Struct({ _tag: Schema.Literal('Success') }),
      }),
    ]),
  ),
);

function observeFollowedWorktrees(page: Page) {
  const followed = new Set<string>();
  page.on('websocket', (socket) => {
    if (new URL(socket.url()).pathname !== '/api/live') return;
    const pending = new Map<string, readonly string[]>();
    socket.on('framesent', ({ payload }) => {
      const frame = Option.getOrUndefined(followFrame(String(payload)));
      if (frame?._tag === 'Request')
        pending.set(
          String(frame.id),
          frame.payload.worktrees.map((worktree) => worktree.worktreeId),
        );
    });
    socket.on('framereceived', ({ payload }) => {
      const frame = Option.getOrUndefined(followFrame(String(payload)));
      if (frame?._tag !== 'Exit') return;
      const id = String(frame.requestId);
      for (const worktree of pending.get(id) ?? []) followed.add(worktree);
      pending.delete(id);
    });
  });
  return (worktreeId: string) => followed.has(worktreeId);
}

export async function capturePreviewRequests(context: BrowserContext) {
  const requests: { navigation: boolean; marker: boolean }[] = [];
  const executions: string[] = [];
  const violations: string[] = [];
  context.on('console', (message) => {
    if (message.text() === 'AUDIT_ONLY_PREVIEW_EXECUTED')
      executions.push(message.text());
    if (
      message.type() === 'error' &&
      message.text().includes('Content Security Policy')
    )
      violations.push(message.text());
  });
  await context.route(
    /https?:\/\/(?:audit-exfil\.invalid\/|[^/]+\/preview-capture(?:\?|$))/,
    async (route) => {
      requests.push({
        navigation: route.request().isNavigationRequest(),
        marker:
          new URL(route.request().url()).searchParams
            .get('d')
            ?.includes('AUDIT_ONLY_CONTENT') ?? false,
      });
      await route.fulfill({ contentType: 'text/html', body: 'Intercepted' });
    },
  );
  return { requests, executions, violations };
}

export async function liveRouter(context: BrowserContext) {
  const network = browserNetwork(context);
  await network.live.route();
  return {
    observeFollowedWorktrees,
    hold: network.live.hold,
    drop: network.live.drop,
    restore: network.live.restore,
    connected: network.live.connected,
    holdNextChangeDiff: (filePath: string) =>
      network.holdNext(
        (request) =>
          request.method() === 'POST' &&
          pathOf(request).endsWith('/changes/diffs') &&
          (request.postData() ?? '').includes(filePath),
        () => network.live.hold(),
      ),
    holdChangesRead: () => network.hold(isChangesRead),
    failChangesRead: () => network.fail(isChangesRead, 503),
    failWorktreeStatusRead: (worktreeId: string) =>
      network.fail(
        (request) =>
          request.method() === 'GET' &&
          pathOf(request) === `/api/worktrees/${worktreeId}/git/status`,
        503,
      ),
    worktreeStatusFailed: (worktreeId: string) =>
      context.waitForEvent('response', (response) => {
        const path = new URL(response.url()).pathname;
        return (
          path === `/api/worktrees/${worktreeId}/git/status` &&
          response.status() === 503
        );
      }),
    releaseHeld: network.live.release,
  };
}

export type LiveRouter = Awaited<ReturnType<typeof liveRouter>>;

export function holdPairingRestore(context: BrowserContext) {
  return browserNetwork(context).holdNext(
    (request) =>
      request.method() === 'GET' && pathOf(request) === '/api/session',
  );
}

export function holdNextPost(context: BrowserContext, ending: string) {
  return browserNetwork(context).holdNext(
    (request) =>
      request.method() === 'POST' && pathOf(request).endsWith(ending),
  );
}

export function failInventory(context: BrowserContext) {
  return browserNetwork(context).fail(
    (request) => pathOf(request) === '/api/inventory',
    503,
  );
}

export function failChangesRead(context: BrowserContext) {
  return browserNetwork(context).fail(isChangesRead, 503);
}

function isChangesRead(request: RoutedRequest) {
  return (
    request.method() === 'GET' &&
    /^\/api\/worktrees\/[^/]+\/changes$/.test(pathOf(request))
  );
}

export function failRemoteStatus(context: BrowserContext, address: string) {
  return browserNetwork(context).fail(
    (request) => request.url() === `${address}/api/environment`,
    503,
  );
}

export function waitForRemoteStatusFailure(page: Page, address: string) {
  return page.waitForResponse(
    (response) =>
      response.url() === `${address}/api/environment` &&
      response.status() === 503,
  );
}

export function failSharingRead(context: BrowserContext) {
  return browserNetwork(context).fail(
    (request) =>
      request.method() === 'GET' && pathOf(request) === '/api/access',
    503,
  );
}

export function failRemoteRequests(context: BrowserContext, address: string) {
  return browserNetwork(context).fail(
    (request) => new URL(request.url()).origin === address,
    503,
  );
}

export function waitForRemoteHealthFailure(page: Page, address: string) {
  return page.waitForResponse(
    (response) =>
      response.url() === `${address}/api/health` && response.status() === 503,
  );
}
