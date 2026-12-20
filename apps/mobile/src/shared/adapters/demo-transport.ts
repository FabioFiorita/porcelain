import { Schema } from 'effect';
import type { Transport } from '@porcelain/client/transport';
import {
  ENVIRONMENT_PROTOCOL,
  apiErrorSchema,
} from '@porcelain/contracts/shared';
import {
  readServiceUpdateResponseSchema,
  readReviewGitSettingsResponseSchema,
} from '@porcelain/contracts/access';
import {
  readInventoryResponseSchema,
  listFilePreferencesResponseSchema,
} from '@porcelain/contracts/projects';
import {
  readTextFileResponseSchema,
  listDirectoryResponseSchema,
  listWorktreePathsResponseSchema,
} from '@porcelain/contracts/files';
import {
  readChangesResponseSchema,
  readGitStatusResponseSchema,
  readWorktreeSummaryResponseSchema,
  readChangeDiffsResponseSchema,
  readChangeLinesResponseSchema,
  listReviewedFilesResponseSchema,
  setReviewedFilesResponseSchema,
  listCommitsResponseSchema,
  listFileCommitsResponseSchema,
  readCommitFilesResponseSchema,
  readCommitDiffsResponseSchema,
  listBranchBasesResponseSchema,
  readBranchChangesResponseSchema,
  readBranchDiffsResponseSchema,
} from '@porcelain/contracts/changes';
import {
  readWalkthroughResponseSchema,
  walkthroughConversationsResponseSchema,
  walkthroughWriterSettingsSchema,
  type WalkthroughConversationsResponse,
} from '@porcelain/contracts/walkthroughs';
import {
  addCommentRequestSchema,
  publishReviewRequestSchema,
  reviewPreviewResponseSchema,
  type CommentsResponse,
} from '@porcelain/contracts/comments';
import { anchorLabel } from '@porcelain/client/comments/rules';
import {
  demoRemote,
  demoProjectId,
  demoWorktreeId,
  demoHead,
  demoBase,
  demoFingerprint,
  demoTime,
  demoBranch,
  demoBranchRef,
  demoBaseRef,
  demoFiles,
  demoOldText,
  demoPatch,
  demoInventory,
  demoChanges,
  demoCommits,
  demoWalkthrough,
} from './demo-data';
import {
  demoPullRequestIdentity,
  demoPullRequestUrl,
  demoPullRequests,
} from './demo-pull-request';

function jsonResponse(value: unknown, init?: ResponseInit) {
  return new Response(JSON.stringify(value), {
    ...init,
    headers: { 'content-type': 'application/json' },
  });
}

function json<A, I>(schema: Schema.Codec<A, I>, value: A) {
  return jsonResponse(Schema.encodeSync(schema)(value));
}

const refusals = {
  403: 'Forbidden',
  404: 'Not Found',
  422: 'Unprocessable Entity',
} as const;
const unavailable =
  'This action needs a connected computer and is unavailable in the demo.';

function refused(statusCode: keyof typeof refusals, message: string) {
  return jsonResponse(
    Schema.encodeSync(apiErrorSchema)({
      statusCode,
      error: refusals[statusCode],
      message,
    }),
    { status: statusCode },
  );
}

const markInput = Schema.Struct({
  path: Schema.String,
  fingerprint: Schema.String,
});
const pathsInput = Schema.Struct({
  paths: Schema.Array(Schema.Array(Schema.String)),
});
const questionInput = Schema.Struct({
  anchor: Schema.Union([
    Schema.Struct({ kind: Schema.Literal('walkthrough') }),
    Schema.Struct({ kind: Schema.Literal('stop'), title: Schema.String }),
  ]),
  text: Schema.String,
});

export function demoMetadata(url: URL): Response | undefined {
  if (url.origin !== demoRemote.address) return undefined;
  if (url.pathname === '/api/health')
    return jsonResponse({
      status: 'ok',
      environmentId: demoRemote.environmentId,
    });
  if (url.pathname === '/api/environment')
    return jsonResponse({
      environmentId: demoRemote.environmentId,
      name: demoRemote.name,
      version: null,
      protocol: ENVIRONMENT_PROTOCOL,
    });
  if (url.pathname === '/api/session')
    return jsonResponse({
      kind: 'device',
      environmentId: demoRemote.environmentId,
      deviceId: demoRemote.environmentId,
      trusted: false,
    });
  return refused(422, unavailable);
}

function demoResource(path: string, resource: string) {
  return path === resource || path.startsWith(`${resource}/`);
}

export function createDemoTransport(): Transport {
  const files = new Map(Object.entries(demoFiles));
  const reviewedScopes = new Map<
    string,
    Map<string, { path: string; fingerprint: string; reviewedAt: string }>
  >();
  let conversations: WalkthroughConversationsResponse['conversations'] = [];
  let decisions: WalkthroughConversationsResponse['decisions'] = [];
  let comments: CommentsResponse['comments'] = [];
  let commentCount = 0;
  const commentsView = (): CommentsResponse => ({
    branch: demoBranch,
    headOid: demoHead,
    comments,
    markdown: [
      `Comments on ${demoBranch} at ${demoHead.slice(0, 7)}:`,
      ...comments
        .filter((comment) => comment.publication.status === 'draft')
        .map((comment) => `- ${anchorLabel(comment.anchor)}: ${comment.text}`),
    ].join('\n'),
  });
  let preferences: { path: string; pinned: boolean; hidden: boolean }[] = [];
  const pullRequests = demoPullRequests();
  const worktree = `/api/worktrees/${demoWorktreeId}`;
  const original = (path: string) =>
    path === 'src/welcome.ts' ? demoOldText : (demoFiles[path] ?? '');
  const diff = { kind: 'text' as const, patch: demoPatch };
  const commitPaths = (oid: string) =>
    oid === demoHead
      ? ['src/welcome.ts', 'src/welcome.test.ts']
      : ['README.md'];
  const committedDiff = (path: string) => {
    const text =
      path === 'src/welcome.ts' ? demoOldText : (demoFiles[path] ?? '');
    const lines = text.trimEnd().split('\n');
    return {
      kind: 'text' as const,
      patch: `diff --git a/${path} b/${path}\nnew file mode 100644\n--- /dev/null\n+++ b/${path}\n@@ -0,0 +1,${lines.length} @@\n${lines.map((line) => `+${line}`).join('\n')}\n`,
    };
  };

  return async (input, init) => {
    const url = new URL(input, demoRemote.address);
    const path = url.pathname;
    const method = init?.method?.toUpperCase() ?? 'GET';
    if (
      url.origin !== demoRemote.address ||
      (path.startsWith('/api/worktrees/') && !demoResource(path, worktree)) ||
      (path.startsWith('/api/projects/') &&
        !demoResource(path, `/api/projects/${demoProjectId}`))
    )
      return refused(404, 'Not a demo resource.');
    const body: unknown = init?.body
      ? JSON.parse(await requestText(init.body))
      : {};
    const pullRequest = pullRequests(path, method, body);
    if (pullRequest) return pullRequest;
    if (path === '/api/service/update' && method === 'GET')
      return json(readServiceUpdateResponseSchema, {
        managed: false,
        version: undefined,
        latest: undefined,
        available: false,
        running: false,
        last: undefined,
        canUpdate: false,
      });
    if (path === '/api/review-git-settings' && method === 'GET')
      return json(readReviewGitSettingsResponseSchema, {
        kind: 'unconfigured',
      });
    if (path === '/api/remote-access')
      return refused(403, 'The local demo has no network sharing settings.');
    if (path === '/api/inventory' || path === '/api/inventory/refresh')
      return json(readInventoryResponseSchema, demoInventory);
    if (path.endsWith('/file-preferences')) {
      if (method === 'PUT') {
        const value = Schema.decodeUnknownSync(
          Schema.Struct({
            path: Schema.String,
            flag: Schema.Literals(['pinned', 'hidden']),
            value: Schema.Boolean,
          }),
        )(body);
        const previous = preferences.find(
          (entry) => entry.path === value.path,
        ) ?? { path: value.path, pinned: false, hidden: false };
        preferences = [
          ...preferences.filter((entry) => entry.path !== value.path),
          { ...previous, [value.flag]: value.value },
        ];
      }
      return json(listFilePreferencesResponseSchema, { preferences });
    }
    if (path === `${worktree}/summary`)
      return json(readWorktreeSummaryResponseSchema, {
        environmentId: demoRemote.environmentId,
        worktreeId: demoWorktreeId,
        additions: 2,
        deletions: 1,
        binaryFiles: 0,
      });
    if (path === `${worktree}/changes`)
      return json(readChangesResponseSchema, demoChanges);
    if (path === `${worktree}/git/status`)
      return json(readGitStatusResponseSchema, {
        ...demoChanges,
        consistency: 'best-effort',
        branch: {
          name: demoBranch,
          upstream: undefined,
          ahead: 0,
          behind: 0,
          remoteName: undefined,
          sourceRef: undefined,
          upstreamOid: undefined,
          stashes: [],
          discarded: [],
        },
        headCommit: { subject: 'Add a welcome message' },
        changes: demoChanges.changes.flatMap((file) => file.comparisons),
      });
    if (path === `${worktree}/changes/diffs`) {
      const { selections } = Schema.decodeUnknownSync(
        Schema.Struct({
          selections: Schema.Array(
            Schema.Struct({
              scope: Schema.Literals(['staged', 'unstaged']),
              oldPath: Schema.UndefinedOr(Schema.NullOr(Schema.String)),
              newPath: Schema.UndefinedOr(Schema.NullOr(Schema.String)),
            }),
          ),
        }),
      )(body);
      return json(readChangeDiffsResponseSchema, {
        environmentId: demoRemote.environmentId,
        worktreeId: demoWorktreeId,
        statusToken: demoFingerprint,
        diffs: selections.map((selection) => ({
          selection: {
            ...selection,
            oldPath: selection.oldPath ?? undefined,
            newPath: selection.newPath ?? undefined,
          },
          content: diff,
        })),
      });
    }
    if (path === `${worktree}/changes/lines`) {
      const file = url.searchParams.get('path') ?? '';
      const from = Number(url.searchParams.get('from'));
      const to = Number(url.searchParams.get('to'));
      const at = url.searchParams.get('at') === 'head' ? 'head' : 'worktree';
      const text = at === 'head' ? original(file) : (files.get(file) ?? '');
      return json(readChangeLinesResponseSchema, {
        environmentId: demoRemote.environmentId,
        worktreeId: demoWorktreeId,
        at,
        path: file,
        from,
        to,
        lines: text.split('\n').slice(from - 1, to),
      });
    }
    if (path === `${worktree}/text`) {
      const file = url.searchParams.get('path') ?? '';
      const text = files.get(file);
      if (text === undefined) return refused(404, 'Sample file not found.');
      return json(readTextFileResponseSchema, {
        worktreeId: demoWorktreeId,
        path: file,
        encoding: 'utf-8',
        byteLength: new TextEncoder().encode(text).length,
        text,
        contentFingerprint: demoFingerprint,
      });
    }
    if (path === `${worktree}/paths`)
      return json(listWorktreePathsResponseSchema, {
        worktreeId: demoWorktreeId,
        paths: [...files.keys()],
      });
    if (path === `${worktree}/directory`) {
      const directory = url.searchParams.get('path') ?? '';
      const entries = new Map<string, 'file' | 'directory'>();
      for (const file of files.keys()) {
        const prefix = directory ? `${directory}/` : '';
        if (!file.startsWith(prefix)) continue;
        const rest = file.slice(prefix.length);
        const name = rest.split('/')[0];
        if (name) entries.set(name, rest.includes('/') ? 'directory' : 'file');
      }
      return json(listDirectoryResponseSchema, {
        worktreeId: demoWorktreeId,
        path: directory,
        entries: [...entries].map(([name, kind]) => ({ name, kind })),
      });
    }
    if (
      path === `${worktree}/reviewed` ||
      path === `${worktree}/reviewed-bulk`
    ) {
      const scopeInput = Schema.decodeUnknownSync(
        Schema.Struct({
          scope: Schema.optional(Schema.String),
          branch: Schema.optional(Schema.String),
        }),
      )(body);
      const scope =
        scopeInput.scope ?? url.searchParams.get('scope') ?? 'worktree';
      const key = JSON.stringify([
        scope,
        scope === 'branch'
          ? (scopeInput.branch ??
            url.searchParams.get('branch') ??
            demoBranchRef)
          : '',
      ]);
      const marks =
        reviewedScopes.get(key) ??
        new Map<
          string,
          { path: string; fingerprint: string; reviewedAt: string }
        >();
      reviewedScopes.set(key, marks);
      const reviewed = () => ({
        worktreeId: demoWorktreeId,
        marks: [...marks.values()],
      });
      if (method === 'PUT') {
        const values = path.endsWith('-bulk')
          ? Schema.decodeUnknownSync(
              Schema.Struct({ files: Schema.Array(markInput) }),
            )(body).files
          : [Schema.decodeUnknownSync(markInput)(body)];
        for (const value of values)
          marks.set(value.path, { ...value, reviewedAt: demoTime });
        if (path.endsWith('-bulk'))
          return json(setReviewedFilesResponseSchema, {
            ...reviewed(),
            marked: values.map((value) => value.path),
            conflicts: [],
          });
      }
      if (method === 'DELETE') {
        const paths = path.endsWith('-bulk')
          ? Schema.decodeUnknownSync(
              Schema.Struct({ paths: Schema.Array(Schema.String) }),
            )(body).paths
          : [url.searchParams.get('path') ?? ''];
        for (const path of paths) marks.delete(path);
      }
      return json(listReviewedFilesResponseSchema, reviewed());
    }
    if (path === `${worktree}/commits`)
      return json(listCommitsResponseSchema, demoCommits);
    if (path === `${worktree}/file-commits`)
      return json(listFileCommitsResponseSchema, {
        commits: demoCommits.commits
          .filter((commit) =>
            commitPaths(commit.oid).includes(
              url.searchParams.get('path') ?? '',
            ),
          )
          .map((commit) => ({
            commit,
            path: url.searchParams.get('path') ?? 'src/welcome.ts',
            previousPath: undefined,
            status: 'added' as const,
          })),
        nextAfter: undefined,
        tip: demoHead,
        boundary: undefined,
        restarted: false,
      });
    const commitFiles = path.match(
      new RegExp(`^${worktree}/commits/([a-f0-9]{40})/files$`),
    );
    if (commitFiles) {
      const commit = demoCommits.commits.find(
        (entry) => entry.oid === commitFiles[1],
      );
      if (!commit) return refused(404, 'Sample commit not found.');
      return json(readCommitFilesResponseSchema, {
        commit,
        comparison:
          commit.oid === demoHead
            ? { kind: 'parent', parentNumber: 1, baseOid: demoBase }
            : { kind: 'empty-tree' },
        files: commitPaths(commit.oid).map((path) => ({
          oldPath: undefined,
          newPath: path,
          status: 'added' as const,
          oldMode: '000000',
          newMode: '100644',
        })),
      });
    }
    if (path.match(new RegExp(`^${worktree}/commits/[a-f0-9]{40}/diffs$`))) {
      const { paths } = Schema.decodeUnknownSync(pathsInput)(body);
      return json(readCommitDiffsResponseSchema, {
        commitOid: path.split('/').at(-2) ?? demoHead,
        diffs: paths.map((paths) => ({
          paths,
          content: committedDiff(paths[0] ?? ''),
        })),
      });
    }
    if (path === `${worktree}/branch-bases`)
      return json(listBranchBasesResponseSchema, {
        defaultRef: demoBaseRef,
        bases: [{ ref: demoBaseRef, name: 'main', remote: false }],
      });
    if (path === `${worktree}/branch-changes`)
      return json(readBranchChangesResponseSchema, {
        worktreeId: demoWorktreeId,
        head: { oid: demoHead, branch: demoBranchRef },
        base: { ref: demoBaseRef, oid: demoBase },
        mergeBaseOid: demoBase,
        commits: 1,
        files: commitPaths(demoHead).map((path) => ({
          path,
          oldPath: undefined,
          newPath: path,
          status: 'added' as const,
          oldMode: '000000',
          newMode: '100644',
          fingerprint: demoFingerprint,
        })),
      });
    if (path === `${worktree}/branch-changes/diffs`)
      return json(readBranchDiffsResponseSchema, {
        diffs: Schema.decodeUnknownSync(pathsInput)(body).paths.map(
          (paths) => ({ paths, content: committedDiff(paths[0] ?? '') }),
        ),
      });
    if (path === '/api/walkthrough-settings' && method === 'GET')
      return json(walkthroughWriterSettingsSchema, {
        writer: demoWalkthrough.writer,
        models: [
          {
            ...demoWalkthrough.writer,
            label: 'Simulated demo',
            efforts: ['medium'],
            defaultEffort: 'medium',
          },
        ],
      });
    if (path === `${worktree}/walkthrough` && method === 'GET')
      return json(
        readWalkthroughResponseSchema,
        url.searchParams.has('excerptStep')
          ? {
              walkthrough: undefined,
              freshness: 'unknown',
              capturedRunId: demoWalkthrough.id,
              capturedPatch: demoPatch,
            }
          : { walkthrough: demoWalkthrough, freshness: 'current' },
      );
    const conversationPath = `${worktree}/walkthrough/${demoWalkthrough.id}/conversations`;
    const view = () => ({
      runId: demoWalkthrough.id,
      pullRequestNumber: undefined,
      conversations,
      decisions,
    });
    if (path === `${conversationPath}/messages` && method === 'POST') {
      const value = Schema.decodeUnknownSync(questionInput)(body);
      const id = `demo-message-${conversations.reduce((total, entry) => total + entry.messages.length, 0)}`;
      const messages: WalkthroughConversationsResponse['conversations'][number]['messages'] =
        [
          {
            author: 'developer',
            id,
            text: value.text,
            createdAt: demoTime,
          },
          {
            author: 'agent',
            id: `${id}-reply`,
            replyTo: id,
            createdAt: demoTime,
            state: {
              status: 'answered',
              text: 'Simulated demo reply: trimming removes accidental spaces. When the result is blank, the greeting uses “friend”. In a connected project, your signed-in agent answers questions about the actual change.',
              answeredAt: demoTime,
              durationMs: 0,
              costUsd: undefined,
            },
          },
        ];
      const key = JSON.stringify(value.anchor);
      const previous = conversations.find(
        (entry) => JSON.stringify(entry.anchor) === key,
      );
      conversations = [
        ...conversations.filter((entry) => entry !== previous),
        {
          runId: demoWalkthrough.id,
          anchor: value.anchor,
          messages: [...(previous?.messages ?? []), ...messages],
        },
      ];
      return json(walkthroughConversationsResponseSchema, view());
    }
    if (path === conversationPath)
      return json(walkthroughConversationsResponseSchema, view());
    const decisionPath = `${worktree}/walkthrough/${demoWalkthrough.id}/calls/`;
    if (path.startsWith(decisionPath) && method === 'PUT') {
      const [step, call] = path
        .slice(decisionPath.length)
        .split('/')
        .map((part) => Number(part));
      const choice = Schema.decodeUnknownSync(
        Schema.Struct({
          decided: Schema.Boolean,
          option: Schema.optional(Schema.String),
        }),
      )(body);
      decisions = decisions.filter(
        (entry) => entry.step !== step || entry.call !== call,
      );
      if (choice.decided && step !== undefined && call !== undefined)
        decisions = [
          ...decisions,
          {
            step,
            call,
            option: choice.option,
            decidedBy: {
              kind: 'device',
              deviceId: demoRemote.environmentId,
            },
            decidedAt: demoTime,
          },
        ];
      return json(walkthroughConversationsResponseSchema, view());
    }
    const commentsPath = `${worktree}/comments`;
    const drafts = () =>
      comments.filter((comment) => comment.publication.status === 'draft');
    if (path === `${commentsPath}/review` && method === 'GET')
      return json(
        reviewPreviewResponseSchema,
        drafts().length === 0
          ? { kind: 'unavailable', reason: 'no-comments' }
          : {
              kind: 'available',
              pullRequest: {
                ...demoPullRequestIdentity,
                url: demoPullRequestUrl,
                title: 'A warmer welcome for every visitor',
              },
              comparison: {
                headOid: demoHead,
                baseRef: 'main',
                mergeBaseOid: demoBase,
              },
              inline: drafts().flatMap((comment) =>
                comment.anchor.kind === 'lines'
                  ? [
                      {
                        id: comment.id,
                        path: comment.anchor.path,
                        side:
                          comment.anchor.side === 'additions'
                            ? ('RIGHT' as const)
                            : ('LEFT' as const),
                        ...(comment.anchor.start === comment.anchor.end
                          ? {}
                          : { startLine: comment.anchor.start }),
                        line: comment.anchor.end,
                        body: comment.text,
                      },
                    ]
                  : [],
              ),
              general: drafts().flatMap((comment) =>
                comment.anchor.kind === 'lines'
                  ? []
                  : [
                      {
                        id: comment.id,
                        location: anchorLabel(comment.anchor),
                        reason: comment.anchor.kind,
                        body: comment.text,
                      },
                    ],
              ),
            },
      );
    if (path === `${commentsPath}/review` && method === 'POST') {
      const { bodies } = Schema.decodeUnknownSync(publishReviewRequestSchema)(
        body,
      );
      const review = `${demoPullRequestUrl}#pullrequestreview-${commentCount + 2}`;
      comments = comments.map((comment) =>
        comment.publication.status === 'draft' &&
        Object.hasOwn(bodies, comment.id)
          ? {
              ...comment,
              publication: {
                status: 'published',
                url: review,
                publishedAt: demoTime,
              },
            }
          : comment,
      );
      return jsonResponse({ url: review, view: commentsView() });
    }
    if (path === commentsPath && method === 'POST') {
      const value = Schema.decodeUnknownSync(addCommentRequestSchema)(body);
      commentCount += 1;
      comments = [
        ...comments,
        {
          id: `demo-comment-${commentCount}`,
          anchor: value.anchor,
          text: value.text,
          headOid: demoHead,
          createdAt: demoTime,
          updatedAt: demoTime,
          publication: { status: 'draft' },
          outdated: false,
        },
      ];
      return jsonResponse(commentsView());
    }
    if (path.startsWith(`${commentsPath}/`) && method === 'PATCH') {
      const { text } = Schema.decodeUnknownSync(
        Schema.Struct({ text: Schema.String }),
      )(body);
      const id = path.slice(commentsPath.length + 1);
      comments = comments.map((comment) =>
        comment.id === id ? { ...comment, text } : comment,
      );
      return jsonResponse(commentsView());
    }
    if (path.startsWith(`${commentsPath}/`) && method === 'DELETE') {
      const id = path.slice(commentsPath.length + 1);
      comments = comments.filter((comment) => comment.id !== id);
      return jsonResponse(commentsView());
    }
    if (path === commentsPath) return jsonResponse(commentsView());
    if (
      path === '/api/health' ||
      path === '/api/environment' ||
      path === '/api/session'
    )
      return demoMetadata(url) ?? jsonResponse({}, { status: 404 });
    return refused(method === 'GET' ? 404 : 422, unavailable);
  };
}

async function requestText(body: BodyInit): Promise<string> {
  if (typeof body === 'string') return body;
  if (body instanceof ArrayBuffer) return new TextDecoder().decode(body);
  if (ArrayBuffer.isView(body)) return new TextDecoder().decode(body);
  return new Response(body).text();
}
