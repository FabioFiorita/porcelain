import { walkthroughConversationsFixture } from '../kit/walkthrough-conversations.ts';
import { walkthroughStepsFixture } from '../kit/walkthrough-steps.ts';
import type { IncomingMessage } from 'node:http';
import { join, resolve } from 'node:path';
import { temporaryServerBuild } from '@porcelain/server/kit/sandbox';
import type {
  BrowserCommand,
  BrowserCommandContext,
  TestProject,
} from 'vite-plus/test/node';
import type {
  CodingToolReplies,
  PairingParts,
  ProjectHomeStep,
  RepoFixture,
  RepoStep,
  ServerAnswer,
  ServerHit,
  ServerName,
  ServerRead,
} from '../kit/protocol.ts';
import { World } from '../kit/world.ts';
import { replaceEditorContent } from '../kit/editor.ts';

declare module 'vitest' {
  export interface ProvidedContext {
    serverBuild: string;
  }
}

const webRoot = resolve(import.meta.dirname, '../..');
const repositoryRoot = resolve(webRoot, '../..');
const evidenceRoot = join(webRoot, 'test-results', 'integration');
const sessionCookie = 'porcelain-session';
const worlds = new Map<string, World>();
let proxied: { target?: unknown } | undefined;

export default async function setup(project: TestProject) {
  const build = await temporaryServerBuild();
  project.provide('serverBuild', build.folder);
  return async () => {
    try {
      const interrupted = await Promise.allSettled(
        [...worlds.entries()].map(async ([session, current]) => {
          const evidence = await Promise.allSettled([
            current.keepEvidence(join(evidenceRoot, `interrupted-${session}`)),
          ]);
          const failures: unknown[] = await current.stop();
          for (const result of evidence)
            if (result.status === 'rejected') failures.push(result.reason);
          if (failures.length > 0)
            throw new AggregateError(
              failures,
              'An interrupted browser fixture could not retain evidence and stop.',
            );
        }),
      );
      const failures: unknown[] = [];
      for (const result of interrupted)
        if (result.status === 'rejected') failures.push(result.reason);
      if (failures.length > 0)
        throw new AggregateError(
          failures,
          'Interrupted browser fixtures could not retain evidence and stop.',
        );
    } finally {
      worlds.clear();
      await build.remove();
    }
  };
}

function sessionOf(cookies: string | undefined): string | undefined {
  for (const cookie of cookies?.split(';') ?? []) {
    const [name, value] = cookie.trim().split('=');
    if (name === sessionCookie) return value;
  }
  return undefined;
}

function world(context: BrowserCommandContext): World {
  const current = worlds.get(context.sessionId);
  if (current === undefined)
    throw new Error(
      'The integration fixtures start a disposable server before a test reaches it.',
    );
  return current;
}

export const serverProxy = {
  '^/(api|review-summaries)(/|$)': {
    target: 'http://127.0.0.1',
    ws: true,
    configure(_proxy: unknown, options: { target?: unknown }) {
      proxied = options;
    },
    bypass(request: IncomingMessage) {
      const session = sessionOf(request.headers.cookie);
      const address =
        session === undefined ? undefined : worlds.get(session)?.server.address;
      if (proxied === undefined || address === undefined) return false;
      proxied.target = address;
      return undefined;
    },
  },
};

const porcelainStart: BrowserCommand<[], void> = async (context) => {
  const failures = await worlds.get(context.sessionId)?.stop();
  if (failures?.length)
    throw new AggregateError(
      failures,
      'The previous browser fixture did not stop.',
    );
  worlds.set(
    context.sessionId,
    await World.start(
      repositoryRoot,
      context.project.getProvidedContext().serverBuild,
    ),
  );
  await context.context.addCookies([
    {
      name: sessionCookie,
      value: context.sessionId,
      url: new URL(context.page.url()).origin,
    },
  ]);
};

const porcelainStop: BrowserCommand<[string], string[]> = async (
  context,
  name,
) => {
  const stopping = world(context);
  worlds.delete(context.sessionId);
  await stopping.keepEvidence(
    join(evidenceRoot, name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()),
  );
  const failures = await stopping.stop();
  await context.page.requestGC();
  return failures;
};

const porcelainRead: BrowserCommand<[ServerRead], ServerAnswer> = (
  context,
  request,
) => world(context).read(request);

const porcelainRepo: BrowserCommand<[RepoStep, ServerName], string> = (
  context,
  step,
  server,
) => world(context).repo(step, server);

const porcelainFixture: BrowserCommand<[ServerName], RepoFixture> = (
  context,
  server,
) => world(context).fixture(server);

const porcelainPairingLink: BrowserCommand<
  [string, ServerName, boolean?],
  PairingParts
> = (context, label, server, trusted) =>
  world(context).pairingLink(label, server, trusted);

const porcelainHits: BrowserCommand<[ServerName], ServerHit[]> = (
  context,
  server,
) => world(context).hits(server);

const porcelainProjectHome: BrowserCommand<
  [ProjectHomeStep, ServerName],
  string
> = (context, step, server) => world(context).projectHome(step, server);

const porcelainCodexEffort: BrowserCommand<[boolean], void> = (
  context,
  supportsHigh,
) => world(context).codexEffort(supportsHigh);

const porcelainCodingTool: BrowserCommand<[], CodingToolReplies> = (context) =>
  world(context).codingTool();

const porcelainReplaceEditorContent: BrowserCommand<[string, string], void> = (
  context,
  selector,
  text,
) => replaceEditorContent(context.iframe.locator(selector), text);

const porcelainCollectGarbage: BrowserCommand<[], void> = (context) =>
  context.page.requestGC();

const porcelainPressPageCorner: BrowserCommand<[], void> = (context) =>
  context.iframe.locator('body').click({ position: { x: 8, y: 8 } });

const porcelainPressGutterUtility: BrowserCommand<[], boolean> = (context) =>
  context.iframe
    .locator('[data-utility-button]')
    .first()
    .click({ timeout: 500 })
    .then(
      () => true,
      () => false,
    );

const porcelainAllowClipboardRead: BrowserCommand<[], void> = async (
  context,
) => {
  const frame = await context.frame();
  await context.context.grantPermissions(['clipboard-read'], {
    origin: new URL(frame.url()).origin,
  });
};

const porcelainWalkthroughConversations: BrowserCommand<
  [
    | 'pr'
    | 'no-pr'
    | 'fail'
    | 'recover'
    | 'posts'
    | 'running-update'
    | 'failed-update'
    | 'reject-send'
    | 'other-worktree'
    | 'revision'
    | 'phone-line'
    | 'two-branches',
  ],
  string
> = async (context, action) => {
  if (action !== 'reject-send')
    return walkthroughConversationsFixture(world(context), action);
  await context.context.route(
    '**/api/worktrees/*/walkthrough/*/conversations/messages',
    (route) =>
      route.fulfill({
        status: 404,
        json: {
          statusCode: 404,
          error: 'Not Found',
          message: 'Finished walkthrough or step not found',
        },
      }),
    { times: 1 },
  );
  return '';
};

const porcelainWalkthroughSteps: BrowserCommand<[], string> = async (context) =>
  walkthroughStepsFixture(world(context));

const porcelainProfileMarkdownAutosave: BrowserCommand<
  [string, string, string],
  { editing: number; reading: number }
> = async (context, path, markdown, heading) => {
  const profile = await context.context.newCDPSession(context.page);
  try {
    await profile.send('Profiler.enable');
    await profile.send('Profiler.startPreciseCoverage', { callCount: true });
    const countParses = async () => {
      const { result } = await profile.send('Profiler.takePreciseCoverage');
      return result
        .filter((script) => script.url.includes('/markdown-html.tsx'))
        .flatMap((script) => script.functions)
        .filter((entry) => entry.functionName === 'parseMarkdownDocument')
        .reduce((count, entry) => count + (entry.ranges[0]?.count ?? 0), 0);
    };

    const app = context.iframe;
    await app.getByRole('button', { name: 'Edit', exact: true }).click();
    await replaceEditorContent(
      app.getByRole('textbox', { name: path, exact: true }),
      markdown,
    );
    await app.getByText('Saved', { exact: true }).waitFor();
    const editing = await countParses();
    await app.getByRole('button', { name: 'Done', exact: true }).click();
    await app.getByRole('heading', { name: heading, exact: true }).waitFor();
    return { editing, reading: await countParses() };
  } finally {
    await profile.detach();
  }
};

export const hostCommands = {
  porcelainProfileMarkdownAutosave,
  porcelainWalkthroughSteps,
  porcelainWalkthroughConversations,
  porcelainCollectGarbage,
  porcelainAllowClipboardRead,
  porcelainPressPageCorner,
  porcelainPressGutterUtility,
  porcelainReplaceEditorContent,
  porcelainStart,
  porcelainStop,
  porcelainRead,
  porcelainRepo,
  porcelainFixture,
  porcelainPairingLink,
  porcelainHits,
  porcelainProjectHome,
  porcelainCodingTool,
  porcelainCodexEffort,
};
