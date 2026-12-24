const fixtureWatchWorktreesEventsFromUseCases = `import { Effect } from 'effect';
import { AnnounceWorktreeChangeUseCasePort } from '../../ports/announce-worktree-change-use-case-port.ts';
export const announce = Effect.flatMap(AnnounceWorktreeChangeUseCasePort, (operation) => operation.execute({ worktreeId: 'one', change: 'git' }));`;
const fixtureNativeEventPublisherLayer = `import { Layer as NativeLayer, Effect } from 'effect';
import { EventPublisher as Publisher } from '../../ports/event-publisher.ts';
export const publisherLayer = NativeLayer.effect(Publisher, Effect.succeed({ inventoryChanged: () => Effect.void }));`;
const fixtureReadChangeLinesUseCaseComputes = `import type { ReadChangeLinesService } from '@porcelain/changes/services';
import type { ReadChangeLinesQuery } from '@porcelain/contracts/changes';

export class ReadChangeLinesUseCase {
  private readonly readChangeLines: ReadChangeLinesService;
  execute(input: ReadChangeLinesQuery & { text: string }) {
    const { path, from, to, at, text } = input;
    return this.readChangeLines.execute({ path, from, to, at, text });
  }
}
`;
const route = `
import { FilesApi } from '@porcelain/contracts/files';
import { HttpApiBuilder } from 'effect/http-api';
import { Layer } from 'effect';
const handlers = HttpApiBuilder.group(FilesApi, 'files', (handlers) =>
  handlers.handle('readTextFile', ({ params, query }) => useCases.readTextFile.execute({ ...params, ...query })));
export const routes = HttpApiBuilder.layer(FilesApi).pipe(Layer.provide(handlers));`;
const path = 'apps/server/src/http/routes/files/files-api.ts';

const nativeHealthOperation = `import { Context, Effect, Layer } from 'effect';
export class ReadHealthUseCase extends Context.Service<ReadHealthUseCase, {
  readonly execute: () => Effect.Effect<ReadHealthResponse, MissingEnvironmentIdentityError>
}>()('@porcelain/server/ReadHealthUseCase') {
  static readonly layer = Layer.effect(ReadHealthUseCase, Effect.gen(function* () {
    const reader = yield* ReadEnvironmentService;
    return { execute: Effect.fn('ReadHealthUseCase.execute')(function* (): Effect.fn.Return<ReadHealthResponse, MissingEnvironmentIdentityError> {
      return yield* reader.execute();
    }) };
  }));
}`;
const operation = nativeHealthOperation;

const nativeService = `import { Context, Effect, Layer } from 'effect';
export class ReadEnvironmentService extends Context.Service<ReadEnvironmentService, {
  readonly execute: () => Effect.Effect<ReadEnvironmentResult, MissingEnvironmentIdentityError>
}>()('@porcelain/access/ReadEnvironmentService') {
  static readonly layer = Layer.effect(ReadEnvironmentService, Effect.gen(function* () {
    const identity = yield* EnvironmentIdentityReader;
    return { execute: Effect.fn('ReadEnvironmentService.execute')(function* (): Effect.fn.Return<ReadEnvironmentResult, MissingEnvironmentIdentityError> {
      return { environmentId: identity.environmentId() };
    }) };
  }));
}`;
const nativeIdSource = `import { Context } from 'effect';
export interface IdSource { next(): string; }
export const IdSource = Context.Service<'@porcelain/kernel/IdSource', IdSource>('@porcelain/kernel/IdSource');`;

const effectRuleCases = [
  ...['effect', 'live', 'scoped'].flatMap((method) => [
    {
      rule: 'spec-asserts',
      path: 'apps/server/src/runtime/read.spec.ts',
      valid: `import { it, expect } from '@effect/vitest'; import { read } from './read.ts';
        it.${method}('reads', function* () { const result = yield* read(); expect(result).toBe('saved'); });`,
      invalid: `import { it, expect } from '@effect/vitest'; import { read } from './read.ts';
        it.${method}('reads', function* () { const result = yield* read(); result.map(value => expect(value).toBe('saved')); });`,
      errors: 1,
    },
    {
      rule: 'spec-asserts',
      path: 'apps/server/src/runtime/read.spec.ts',
      valid: `import { it, expect } from '@effect/vitest'; import { Effect } from 'effect'; import { read } from './read.ts';
        it.${method}('reads', () => Effect.gen(function* () { const result = yield* read(); expect(result).toBe('saved'); }));`,
      invalid: `import { it, expect } from '@effect/vitest'; import { Effect } from 'effect'; import { read } from './read.ts';
        it.${method}('reads', () => Effect.gen(function* () { const result = yield* read(); result.map(value => expect(value).toBe('saved')); }));`,
      errors: 1,
    },
  ]),
  ...[
    "import { read } from './read.ts';",
    "import { unrelated } from '../runtime/unrelated.ts';",
    "import { Layer } from '@porcelain/client/access';",
    "import { Effect } from 'effect/socket'; import { it } from '@effect/vitest';",
    "import { readFile } from 'node:fs/promises';",
    "import { test } from '@porcelain/server/kit/server-test';",
    "import { test } from '../../../spec/kit/test.ts';",
    "import { Fake } from '../../../spec/fakes/fake.ts';",
    "import { Store } from '@porcelain/storage';",
    "import { Rpc } from '@effect/rpc';",
    "import { QueryClient } from '@tanstack/query-core';",
  ].map((valid) => ({
    rule: 'spec-imports',
    path: 'apps/server/src/http/read.spec.ts',
    valid,
    invalid:
      "import { Other } from '@porcelain/client/src/features/access/store.ts';",
    errors: 1,
  })),
  ...[
    "import { Other } from '../../../../packages/client/src/features/access/store.ts';",
    "export { Other } from '@porcelain/client/access/private';",
    "export * from '@porcelain/client/src/features/access/store.ts';",
    "import('@porcelain/client/src/features/access/store.ts');",
  ].map((invalid) => ({
    rule: 'spec-imports',
    path: 'apps/server/src/http/read.spec.ts',
    valid: "import { AccessStore } from '@porcelain/client/access';",
    invalid,
    errors: 1,
  })),
  ...[
    'packages/reviews/src/services/read.spec.ts',
    'apps/web/spec/integration/read.test.tsx',
    'apps/web/spec/e2e/read.test.ts',
  ].map((path) => ({
    rule: 'spec-asserts',
    path,
    valid:
      "it('should answer 404', () => { expect(read()).toBe('missing'); });",
    invalid: "it('should answer 404', () => { expect(true).toBe(true); });",
    errors: 2,
  })),
  ...[
    nativeService.replace('readonly execute:', 'execute:'),
    nativeService.replace('static readonly layer', 'readonly layer'),
    nativeService.replace(
      'readonly execute:',
      'readonly refresh: () => Effect.Effect<void>; readonly execute:',
    ),
    nativeService.replace(
      'static readonly layer',
      'constructor(reader: Reader) {} static readonly layer',
    ),
    nativeService.replace('Layer.effect', 'custom.effect'),
    nativeService.replace(
      "import { Context, Effect, Layer } from 'effect';",
      "import { Effect, Layer } from 'effect'; const Context = { Service: makeService };",
    ),
  ].map((invalid) => ({
    rule: 'operation-class-shape',
    path: 'packages/access/src/services/read-environment-service.ts',
    valid: nativeService
      .replaceAll('ReadEnvironmentService', 'CustomCapability')
      .replace("'@porcelain/access/CustomCapability'", "'custom/key'")
      .replace("'CustomCapability.execute'", "'custom tracing'"),
    invalid,
    errors: 1,
  })),
  {
    rule: 'failure-in-service',
    path: 'packages/files/src/errors/path-not-found-error.ts',
    valid:
      "import { Schema } from 'effect'; export class Missing extends Schema.TaggedError<Missing>()('Missing', {}) {}",
    invalid: 'export class Missing extends Error {}',
    errors: 1,
  },
  {
    rule: 'failure-in-service',
    path: 'packages/files/src/errors/path-not-found-error.ts',
    valid:
      "import { Schema } from 'effect'; export class Missing extends Schema.TaggedError<Missing>()('Missing', {}) {}",
    invalid:
      "import { Schema } from 'effect'; export class Missing extends Schema.TaggedError<Missing>()('Missing', {}) {} export const other = 1;",
    errors: 1,
  },
  ...[
    nativeIdSource.replace("IdSource>('", "IdSource>('wrong"),
    nativeIdSource.replace(
      "'@porcelain/kernel/IdSource', IdSource",
      'IdSource, IdSource',
    ),
    nativeIdSource.replace('Context.Service', 'Context.Reference'),
    nativeIdSource.replace('const IdSource', 'let IdSource'),
  ].map((invalid) => ({
    rule: 'models-are-types',
    path: 'packages/kernel/src/ports/id-source.ts',
    valid: nativeIdSource,
    invalid,
    errors: 1,
  })),
  {
    rule: 'models-are-types',
    path: 'packages/kernel/src/models/id-source.ts',
    validPath: 'packages/kernel/src/ports/id-source.ts',
    valid: nativeIdSource,
    invalid: nativeIdSource,
    errors: 2,
  },
  ...['AbortSignal', 'AbortController'].map((raw) => ({
    rule: 'operation-class-shape',
    path: 'apps/server/src/use-cases/access/read-health.ts',
    valid: operation,
    invalid: operation.replace(
      'static readonly layer',
      `private readonly cancellation: ${raw}; static readonly layer`,
    ),
    errors: 1,
  })),

  ...[
    `import { FileDraft } from '@porcelain/client/files'; export { FileDraft };`,
    `import { FileDraft as Draft } from '@porcelain/client/files'; export { Draft as FileDraft };`,
    `import * as files from '@porcelain/client/files'; export { files };`,
    `import type { FileDraftState } from '@porcelain/client/files'; export type { FileDraftState };`,
  ].map((invalid) => ({
    rule: 'client-owns-shared-logic',
    path: 'apps/web/src/features/files/store.ts',
    valid: `import type { FileDraft } from '@porcelain/client/files'; export const snapshot = (draft: FileDraft) => draft.snapshot();`,
    invalid,
    errors: 1,
  })),
  ...['web', 'mobile'].map((app) => ({
    rule: 'web-transport-owner',
    path: `apps/${app}/src/shared/live/socket.ts`,
    validPath: `apps/${app}/src/shared/adapters/live-socket.ts`,
    valid: `import { Effect } from 'effect'; import { Socket } from 'effect/socket'; export const open = (url: string) => Socket.makeWebSocket(url).pipe(Effect.provideService(Socket.WebSocketConstructor, (address) => new WebSocket(address)));`,
    invalid: `export const open = (url: string) => new WebSocket(url);`,
    errors: 1,
  })),

  ...[
    `import { withReadLease } from '@porcelain/effects';`,
    `import { withWriteLease as admit } from '@porcelain/effects/worktree';`,
    `import { WorktreeRead } from '@porcelain/effects';`,
    `import { WorktreeWrite as capability } from '@porcelain/effects/worktree';`,
    `import * as capabilities from '@porcelain/effects';`,
    `export { withReadLease as admit } from '@porcelain/effects';`,
    `export * from '@porcelain/effects/worktree';`,
  ].map((invalid) => ({
    rule: 'worktree-admission-owner',
    path: 'packages/files/src/services/read-text-file-service.ts',
    valid: `import { admittedRead, type WorktreeRead } from '@porcelain/effects';`,
    invalid,
    errors: 1,
  })),
  ...['effect', 'live', 'scoped'].map((modifier) => ({
    rule: 'spec-asserts',
    path: 'apps/server/spec/integration/read.integration.ts',
    valid: `import { it, expect } from '@effect/vitest'; import { read } from './read.ts';
it.${modifier}('reads the saved value', function* () { const result = yield* read(); expect(result).toBe('saved'); });`,
    invalid: `import { it, expect } from '@effect/vitest'; import { Effect } from 'effect'; import { read } from './read.ts';
it.${modifier}('reads the saved value', () => Effect.gen(function* () { const result = yield* read(); expect(result).toBeDefined(); }));`,
    errors: 1,
  })),
  {
    rule: 'spec-asserts',
    path: 'apps/server/src/runtime/read.spec.ts',
    valid: `import { it, expect } from '@effect/vitest'; import { Effect } from 'effect'; import { read } from './read.ts';
it.effect('reads the saved value', () => Effect.gen(function* () { const result = yield* read(); expect(result).toBe('saved'); }));`,
    invalid: `import { it, expect } from 'vite-plus/test'; import { Effect } from 'effect'; import { read } from './read.ts';
it('reads the saved value', () => { Effect.gen(function* () { const result = yield* read(); expect(result).toBe('saved'); }); });`,
    errors: 1,
  },
  {
    rule: 'spec-asserts',
    path: 'apps/server/src/runtime/read.spec.ts',
    valid: `import { it, expect } from '@effect/vitest'; import { Effect } from 'effect'; import { read } from './read.ts';
it.effect('reads the saved value', () => Effect.gen(function* () { const result = yield* read(); expect(result).toBe('saved'); }));`,
    invalid: `import { it, expect } from '@effect/vitest'; import { Effect } from 'effect'; import { read } from './read.ts';
it.effect('reads the saved values', () => Effect.gen(function* () { const result = yield* read(); result.map(value => expect(value).toBe('saved')); }));`,
    errors: 1,
  },
  {
    rule: 'spec-asserts',
    path: 'apps/server/src/runtime/read.spec.ts',
    valid: `import { it, expect } from 'vite-plus/test'; import { read } from './read.ts';
it('reads once', async () => { const test = { read }; const result = await test.read(); expect(result).toBe('saved'); });`,
    invalid: `import { it, expect } from 'vite-plus/test'; import { read } from './read.ts';
it('reads once', async () => { const result = await read(); if (result) it('asserts later', () => expect(result).toBe('saved')); });`,
    errors: 1,
  },

  ...[
    "server.route({ method: 'GET', url: '/api/worktrees/:worktreeId/text' });",
    "server['get']('/api/worktrees/:worktreeId/text', handler);",
    "server.addHook('preHandler', handler);",
    'server.register(otherRoutes);',
  ].map((registration) => ({
    rule: 'feature-route-registrations',
    path,
    valid: route,
    invalid: `${route}\n${registration}`,
    errors: 1,
  })),
  ...[
    route.replace(
      'useCases.readTextFile.execute({ ...params, ...query })',
      'Effect.succeed({ text: "wrong" })',
    ),
    route.replace(
      'useCases.readTextFile.execute({ ...params, ...query })',
      'Effect.andThen(useCases.readTextFile.execute(params), useCases.editFile.execute(query))',
    ),
  ].map((invalid) => ({
    rule: 'feature-route-handler',
    path,
    valid: route.replace(
      "'readTextFile', ({ params, query }) =>",
      'endpointName, async ({ params, query }) =>',
    ),
    invalid,
    errors: 1,
  })),
  ...['', 'input: ReadTextFileInput, signal?: AbortSignal'].map((args) => ({
    rule: 'operation-class-shape',
    path: 'packages/files/src/services/read-text-file-service.ts',
    valid: `import { Context, Effect, Layer } from 'effect';
export class ReadTextFileService extends Context.Service<ReadTextFileService, { readonly execute: (input: ReadTextFileInput) => Effect.Effect<ReadTextFileResult, ReadFailure, WorktreeRead> }>()('@porcelain/files/ReadTextFileService') {
 static readonly layer = Layer.effect(ReadTextFileService, Effect.sync(() => { return { execute: Effect.fn('ReadTextFileService.execute')(function* (input: ReadTextFileInput): Effect.fn.Return<ReadTextFileResult, ReadFailure, WorktreeRead> { return yield* Effect.succeed(result); }) }; }));
}`,
    invalid: `export class ReadTextFileService { execute(${args}): Effect.Effect<ReadTextFileResult, ReadFailure, WorktreeRead> { return Effect.succeed(result); } }`,
    errors: args ? 2 : 1,
  })),
];

for (const invalid of [
  "import { HttpApiClient as Client } from 'effect/http-api';",
  "import * as Client from 'effect/http-api';",
  "import * as Client from 'effect/http-api/HttpApiClient';",
  "const Client = import('effect/http-api');",
  "export { HttpApiClient as Client } from 'effect/http-api';",
  "export * from 'effect/http-api';",
  "import { transportLayer as Client } from '../../../shared/api/effect-client.ts';",
])
  effectRuleCases.push({
    rule: 'web-api-owns-request',
    path: 'packages/client/src/features/files/commands/save.ts',
    valid:
      "import { filesApi } from '../api.ts'; import { runRequest } from '../../../shared/api/effect-client.ts';",
    invalid,
    errors: 1,
  });

for (const path of [
  'packages/client/src/features/files/rules/quick-open.ts',
  'apps/web/src/features/files/rules/quick-open.ts',
])
  effectRuleCases.push({
    rule: 'web-rules-are-pure',
    path,
    valid:
      "import { FILE_QUICK_OPEN_MAX } from '../../../config/limits.ts'; export const limit = FILE_QUICK_OPEN_MAX;",
    invalid:
      "import { queryOptions } from '@tanstack/query-core'; export const options = queryOptions;",
    errors: 1,
  });
for (const path of [
  'apps/web/src/features/access/api.ts',
  'apps/web/src/shared/api/transport.ts',
])
  effectRuleCases.push({
    rule: 'web-api-owns-request',
    path,
    valid: "import { accessApi } from '@porcelain/client/access/api';",
    invalid: "import { HttpApiClient } from 'effect/http-api';",
    errors: 1,
  });

for (const invalid of [
  "import { AtomRef as State } from 'effect/reactivity'; State.make(false);",
  "import * as State from 'effect/reactivity/AtomRef'; State.make(false);",
  "import { make as state } from 'effect/reactivity/AtomRef'; state(false);",
  "import { Atom as State } from 'effect/reactivity'; State.make(false);",
  "import * as State from 'effect/reactivity/Atom'; State.make(false);",
])
  effectRuleCases.push({
    rule: 'web-store-owns-atoms',
    path: 'apps/web/src/features/files/views/ownership.tsx',
    valid:
      "import { AsyncResult } from 'effect/reactivity'; import type { AtomRef } from 'effect/reactivity';",
    invalid,
    errors: 1,
  });
for (const path of [
  'apps/web/src/features/files/store.ts',
  'apps/mobile/src/features/projects/store.ts',
  'packages/client/src/features/files/store.ts',
])
  effectRuleCases.push({
    rule: 'web-store-owns-atoms',
    path,
    valid:
      "import { Atom, AtomRef } from 'effect/reactivity'; const state = AtomRef.make(false);",
    invalid: "import { createStore } from 'zustand/vanilla';",
    errors: 1,
  });

for (const invalid of [
  "import { Atom as State } from 'effect/reactivity'; State.kvs({});",
  "import { kvs as persisted } from 'effect/reactivity/Atom'; persisted({});",
])
  effectRuleCases.push({
    rule: 'web-store-owns-atoms',
    path: 'apps/web/src/features/files/commands/save.ts',
    valid:
      "import { Atom } from 'effect/reactivity'; const command = Atom.fn(() => undefined);",
    invalid,
    errors: 1,
  });

const commentSeenStore = `import type { CommentSeenStore } from '../../src/ports/comment-seen-store.ts';

export class InMemoryCommentSeenStore implements CommentSeenStore {
  private readonly seen = new Map<string, number>();

  seenThrough(input: { worktreeId: string }): number {
    return this.seen.get(input.worktreeId) ?? 0;
  }

  save(input: { worktreeId: string; seenThrough: number }): void {
    this.seen.set(input.worktreeId, input.seenThrough);
  }
}
`;
const filesystemDirectoryReader = `export class FilesystemDirectoryReader implements DirectoryReader {
  async list(
  ): Promise<DirectoryRead> {
    try {
      for await (const entry of await opendir(before.path, {
      })) {
        if (found.length === input.limit) {
        }
      }
    } catch (error) {
    }
  }
}`;
const remoteLinkCases = `import { describe, expect, it } from 'vite-plus/test';
import { remoteLink } from './remotes.ts';

describe('remoteLink', () => {
  it('reads the address, code and environment of a pairing link', () => {
    expect(remoteLink('http://192.0.2.10:4738/pair#c=a&e=env')).toEqual({
      address: 'http://192.0.2.10:4738',
      code: 'a',
      environmentId: 'env',
    });
  });

  it.each(['', 'http://192.0.2.10:4738/pair#c=a'])('reads nothing from %j', (value) => {
    expect(remoteLink(value)).toBeUndefined();
  });
});
`;
const apiErrorCases = `import { apiErrorSchema } from '@porcelain/contracts/shared';
import { expect } from 'vite-plus/test';
import { z } from 'zod';
import { worktreeNotFound } from '../kit/answers.ts';
import { test } from '../kit/server-test.ts';
import { record, text } from '../kit/session.ts';

const unknownChanges = () => ({ method: 'GET', path: \`/api/worktrees/\${'0'.repeat(32)}/changes\` });
const health = () => ({ method: 'GET', path: '/api/health' });

test('the changes of an unknown worktree are refused with the error contract', async ({ session }) => {
  const response = await session.send(unknownChanges());
  const body = record(response.body);
  expect(response.body).toEqual(expect.schemaMatching(apiErrorSchema));
});
`;

const encodedCredential = `import type { CredentialKind, CredentialParts } from '../models/credential.ts';

export function parseCredential(
  kind: CredentialKind,
  value: string,
): CredentialParts | undefined {
  const parts = new RegExp(\`^\${kind}_(?<id>[0-9a-f-]{36})_(?<secret>[\\\\w-]{43})$\`).exec(value)?.groups;
  return parts?.id && parts.secret
    ? { id: parts.id, secret: parts.secret }
    : undefined;
}
`;

const runtimeJobs = `const openServer: OpenServer = async (input) => {
  const jobs: readonly Job[] = [
    new IntervalJob(
      { atStart: true, everyMs: limits.jobs.refreshInventoryMs },
    ),
  ];
};`;

const runtimeUseCases = `const openServer: OpenServer = async (input) => {
  const useCases = { access, projects, files, changes, reviews, gitActions };
  return {
    jobs,
  };
};`;

const observedStoreState = `describe('MarkCommentsSeenService', () => {
  it('records the revision the reader saw', () => {
    expect(seen.seenThrough({ worktreeId })).toBe(2);
  });
});
`;

const nativeLaneUseCase = (body, helpers = '') => `
import { Context, Effect, Layer } from 'effect';
import { Lanes } from '../../runtime/lanes.ts';
import { LaneKeys } from '../../runtime/lane-keys.ts';
import { WorktreeAccess } from '../../runtime/worktree-access.ts';
import { EventPublisher } from '../../ports/event-publisher.ts';
import { CheckWorktreeUseCasePort } from '../../ports/check-worktree-use-case-port.ts';
import { RefreshInventoryUseCasePort } from '../../ports/refresh-inventory-use-case-port.ts';
import { ListReviewedFilesService } from '@porcelain/reviews/services';
import type { WorktreeParams } from '@porcelain/contracts/shared';
export class RuleFixtureUseCase extends Context.Service<RuleFixtureUseCase, {
  readonly execute: (input: WorktreeParams) => Effect.Effect<void>;
}>()('@porcelain/server/RuleFixtureUseCase') {
  static readonly layer = Layer.effect(RuleFixtureUseCase, Effect.gen(function* () {
    const lanes = yield* Lanes;
    const keys = yield* LaneKeys;
    const access = yield* WorktreeAccess;
    const events = yield* EventPublisher;
    const check = yield* CheckWorktreeUseCasePort;
    const refresh = yield* RefreshInventoryUseCasePort;
    const operation = yield* ListReviewedFilesService;
    ${helpers}
    return { execute: Effect.fn('RuleFixtureUseCase.execute')(function* (input) {
      ${body}
    }) };
  }));
}`;

const laneWork = '() => operation.execute(input)';
const singleLane = `yield* lanes.run('one', 'write', ${laneWork});`;
const eventInLane = nativeLaneUseCase(
  `yield* lanes.run('one', 'write', () => events.inventoryChanged());`,
);
const aliasLaneCapabilities = (source) =>
  source
    .replace('{ Lanes }', '{ Lanes as Queue }')
    .replace('yield* Lanes', 'yield* Queue')
    .replace('{ EventPublisher }', '{ EventPublisher as Publisher }')
    .replace('yield* EventPublisher', 'yield* Publisher')
    .replace('{ WorktreeAccess }', '{ WorktreeAccess as Access }')
    .replace('yield* WorktreeAccess', 'yield* Access');
const namespaceLaneCapabilities = (source) =>
  source
    .replace('{ Lanes }', '* as Queue')
    .replace('yield* Lanes', 'yield* Queue.Lanes')
    .replace('{ EventPublisher }', '* as Publisher')
    .replace('yield* EventPublisher', 'yield* Publisher.EventPublisher')
    .replace('{ WorktreeAccess }', '* as Access')
    .replace('yield* WorktreeAccess', 'yield* Access.WorktreeAccess');
const laneFixturePath = 'apps/server/src/use-cases/reviews/rule-fixture.ts';
const nativeLaneCases = [
  ...[
    [
      'run work',
      `lanes.run('one', 'write', () => events.inventoryChanged())`,
      `lanes.run('one', 'write', ${laneWork}, { settled: () => events.inventoryChanged() })`,
    ],
    [
      'success-only hook',
      `lanes.run('one', 'write', () => events.inventoryChanged())`,
      `lanes.run('one', 'write', ${laneWork}, { succeeded: (value) => value.changed ? events.inventoryChanged() : Effect.void })`,
    ],
    [
      'tuple work',
      `lanes.run(['two', 'one', 'one'], 'write', () => events.inventoryChanged())`,
      `lanes.run(['two', 'one', 'one'], 'write', ${laneWork}, { settled: (exit) => exit.value ? events.inventoryChanged() : Effect.void })`,
    ],
    [
      'consistent read',
      `lanes.runConsistent('one', worktree, () => events.inventoryChanged())`,
      `lanes.runConsistent('one', worktree, ${laneWork}); yield* events.inventoryChanged()`,
    ],
    [
      'commit work',
      `lanes.commit('one', () => events.inventoryChanged(), () => Effect.void)`,
      `lanes.commit('one', ${laneWork}, () => events.inventoryChanged())`,
    ],
    [
      'transaction prepare',
      `lanes.transaction('one', () => events.inventoryChanged(), ${laneWork}, () => Effect.void)`,
      `lanes.transaction('one', ${laneWork}, ${laneWork}, () => events.inventoryChanged())`,
    ],
    [
      'transaction commit',
      `lanes.transaction('one', ${laneWork}, () => events.inventoryChanged(), () => Effect.void)`,
      `lanes.transaction('one', ${laneWork}, ${laneWork}, () => events.inventoryChanged())`,
    ],
    [
      'background work',
      `lanes.background('one', () => events.inventoryChanged(), () => Effect.void)`,
      `lanes.background('one', ${laneWork}, () => Effect.void); yield* events.inventoryChanged()`,
    ],
    [
      'finish work',
      `lanes.finish('one', () => events.inventoryChanged())`,
      `lanes.finish('one', ${laneWork}); yield* events.inventoryChanged()`,
    ],
    [
      'access write',
      `access.write(input.worktreeId, () => events.inventoryChanged())`,
      `access.write(input.worktreeId, ${laneWork}, () => events.inventoryChanged())`,
    ],
    [
      'access transaction prepare',
      `access.transaction(input.worktreeId, () => events.inventoryChanged(), ${laneWork}, () => Effect.void)`,
      `access.transaction(input.worktreeId, ${laneWork}, ${laneWork}, () => events.inventoryChanged())`,
    ],
    [
      'access transaction commit',
      `access.transaction(input.worktreeId, ${laneWork}, () => events.inventoryChanged(), () => Effect.void)`,
      `access.transaction(input.worktreeId, ${laneWork}, ${laneWork}, () => events.inventoryChanged())`,
    ],
    [
      'failure branch',
      `lanes.run('one', 'write', () => operation.execute(input).pipe(Effect.catchCause(() => events.inventoryChanged())))`,
      `lanes.run('one', 'write', ${laneWork}); yield* events.inventoryChanged()`,
    ],
  ].map(([state, invalid, valid]) => ({
    state,
    rule: 'events-after-lane',
    path: laneFixturePath,
    valid: nativeLaneUseCase(`yield* ${valid};`),
    invalid: nativeLaneUseCase(`yield* ${invalid};`),
    errors: 1,
  })),
  {
    state:
      'live Git progress is explicit while completion waits for settlement',
    rule: 'events-after-lane',
    path: laneFixturePath,
    valid: nativeLaneUseCase(
      `yield* lanes.run('one', 'write', () => events.gitActionProgressed(receipt));`,
    ),
    invalid: nativeLaneUseCase(
      `yield* lanes.run('one', 'write', () => events.gitActionChanged(receipt));`,
    ),
    errors: 1,
  },
  ...[
    ['same key', `lanes.run('one', 'read', ${laneWork})`],
    ['different key', `lanes.run('two', 'write', ${laneWork})`],
    ['nested tuple', `lanes.run(['one', 'two'], 'write', ${laneWork})`],
    ['commit', `lanes.commit('two', ${laneWork}, () => Effect.void)`],
    [
      'transaction',
      `lanes.transaction('two', ${laneWork}, ${laneWork}, () => Effect.void)`,
    ],
    ['consistent read', `lanes.runConsistent('two', worktree, ${laneWork})`],
    ['finish', `lanes.finish('two', ${laneWork})`],
    ['opaque callback', `lanes.run('two', 'write', input.work)`],
    ['access read', `access.read(input.worktreeId, ${laneWork})`],
    ['access write', `access.write(input.worktreeId, ${laneWork})`],
    [
      'access reviews',
      `access.reviews(input.worktreeId, 'write', ${laneWork})`,
    ],
    [
      'access transaction',
      `access.transaction(input.worktreeId, ${laneWork}, ${laneWork}, () => Effect.void)`,
    ],
    ['worktree check', 'check.execute(input)'],
    ['inventory refresh', 'refresh.execute(input)'],
  ].map(([state, nested]) => ({
    state,
    rule: 'no-nested-lane',
    path: laneFixturePath,
    valid: nativeLaneUseCase(`yield* ${nested}; ${singleLane}`),
    invalid: nativeLaneUseCase(
      `yield* lanes.run('one', 'write', () => ${nested});`,
    ),
    errors: 1,
  })),
  ...[
    [
      'helper event',
      'events-after-lane',
      'events.inventoryChanged()',
      `${singleLane} yield* announce();`,
      `yield* lanes.run('one', 'write', announce);`,
    ],
    [
      'helper nesting',
      'no-nested-lane',
      `lanes.run('two', 'write', () => Effect.void)`,
      `yield* announce(); ${singleLane}`,
      `yield* lanes.run('one', 'write', () => announce());`,
    ],
    [
      'helper worktree check',
      'no-nested-lane',
      `check.execute({ worktreeId: 'one' })`,
      `yield* announce(); ${singleLane}`,
      `yield* lanes.run('one', 'write', announce);`,
    ],
  ].map(([state, rule, effect, valid, invalid]) => ({
    state,
    rule,
    path: laneFixturePath,
    valid: nativeLaneUseCase(
      valid,
      `const announce = Effect.fn('announce')(function* () { return yield* ${effect}; });`,
    ),
    invalid: nativeLaneUseCase(
      invalid,
      `const announce = Effect.fn('announce')(function* () { return yield* ${effect}; });`,
    ),
    errors: 1,
  })),
  {
    state: 'event helper through callback alias',
    rule: 'events-after-lane',
    path: laneFixturePath,
    valid: nativeLaneUseCase(
      `${singleLane} yield* announce();`,
      `function announce() { return events.inventoryChanged(); } const work = announce;`,
    ),
    invalid: nativeLaneUseCase(
      `yield* lanes.run('one', 'write', work);`,
      `function announce() { return events.inventoryChanged(); } const work = announce;`,
    ),
    errors: 1,
  },
  {
    state: 'uncalled helper',
    rule: 'events-after-lane',
    path: laneFixturePath,
    valid: nativeLaneUseCase(
      `yield* lanes.run('one', 'write', () => Effect.gen(function* () { function unused() { return events.inventoryChanged(); } return; }));`,
    ),
    invalid: eventInLane,
    errors: 1,
  },
  {
    state: 'uncalled Effect.fn helper',
    rule: 'events-after-lane',
    path: laneFixturePath,
    valid: nativeLaneUseCase(
      `yield* lanes.run('one', 'write', () => Effect.gen(function* () { const unused = Effect.fn('unused')(function* () { yield* events.inventoryChanged(); }); return; }));`,
    ),
    invalid: eventInLane,
    errors: 1,
  },
  {
    state: 'event in progress callback',
    rule: 'events-after-lane',
    path: laneFixturePath,
    valid: nativeLaneUseCase(`${singleLane} yield* events.inventoryChanged();`),
    invalid: nativeLaneUseCase(
      `yield* access.write(input.worktreeId, () => operation.execute({ onProgress: () => events.inventoryChanged() }));`,
    ),
    errors: 1,
  },
  ...[
    ['events-after-lane', 'events.inventoryChanged()'],
    ['no-nested-lane', `lanes.run('two', 'read', () => Effect.void)`],
  ].flatMap(([rule, effect]) => [
    {
      state: 'invoked Effect.fn transform',
      rule,
      path: laneFixturePath,
      valid: nativeLaneUseCase(
        singleLane,
        `const work = Effect.fn('work')(function* () {}, Effect.tap(() => ${effect}));`,
      ),
      invalid: nativeLaneUseCase(
        `yield* lanes.run('one', 'write', work);`,
        `const work = Effect.fn('work')(function* () {}, Effect.tap(() => ${effect}));`,
      ),
      errors: 1,
    },
    {
      state: 'named object callback',
      rule,
      path: laneFixturePath,
      valid: nativeLaneUseCase(
        `${singleLane} yield* operation.execute({ onProgress: announce });`,
        `const announce = () => ${effect};`,
      ),
      invalid: nativeLaneUseCase(
        `yield* lanes.run('one', 'write', () => operation.execute({ onProgress: announce }));`,
        `const announce = () => ${effect};`,
      ),
      errors: 1,
    },
    {
      state: 'uncalled object callback',
      rule,
      path: laneFixturePath,
      valid: nativeLaneUseCase(
        `yield* lanes.run('one', 'write', () => Effect.gen(function* () { const handlers = { unused: () => ${effect} }; return; }));`,
      ),
      invalid: nativeLaneUseCase(
        `yield* lanes.run('one', 'write', () => ${effect});`,
      ),
      errors: 1,
    },
    {
      state: 'property key is not a callback reference',
      rule,
      path: laneFixturePath,
      valid: nativeLaneUseCase(
        `yield* lanes.run('one', 'write', () => operation.execute({ onProgress: () => Effect.void }));`,
        `const onProgress = () => ${effect};`,
      ),
      invalid: nativeLaneUseCase(
        `yield* lanes.run('one', 'write', () => operation.execute({ onProgress }));`,
        `const onProgress = () => ${effect};`,
      ),
      errors: 1,
    },
  ]),
  ...['start', 'background'].map((method) => ({
    state: `independently scheduled ${method}`,
    rule: 'no-nested-lane',
    path: laneFixturePath,
    valid: nativeLaneUseCase(
      `yield* lanes.run('one', 'write', () => lanes.${method}(${method === 'background' ? "'two', " : ''}${method === 'background' ? laneWork : `() => lanes.run('two', 'write', ${laneWork})`}, () => Effect.void));`,
    ),
    invalid: nativeLaneUseCase(
      `yield* lanes.run('one', 'write', () => lanes.run('two', 'write', ${laneWork}));`,
    ),
    errors: 1,
  })),
  {
    state: 'independent event outside a lane',
    rule: 'events-after-lane',
    path: laneFixturePath,
    valid: nativeLaneUseCase(
      `yield* lanes.run('one', 'write', () => lanes.start(() => events.inventoryChanged(), () => Effect.void));`,
    ),
    invalid: eventInLane,
    errors: 1,
  },
  {
    state: 'deduplicates nested event sites',
    rule: 'events-after-lane',
    path: laneFixturePath,
    valid: nativeLaneUseCase(`${singleLane} yield* events.inventoryChanged();`),
    invalid: nativeLaneUseCase(
      `yield* lanes.run('one', 'write', () => lanes.run('two', 'write', () => events.inventoryChanged()));`,
    ),
    errors: 1,
  },
  {
    state: 'deduplicates nested lane sites',
    rule: 'no-nested-lane',
    path: laneFixturePath,
    valid: nativeLaneUseCase(
      `yield* lanes.run(['one', 'two', 'three'], 'write', ${laneWork});`,
    ),
    invalid: nativeLaneUseCase(
      `yield* lanes.run('one', 'write', () => lanes.run('two', 'write', () => lanes.run('three', 'read', ${laneWork})));`,
    ),
    errors: 2,
  },
  ...[
    ['yielded service', (source) => source],
    [
      'aliased service',
      (source) =>
        source
          .replace(
            '{ ListReviewedFilesService }',
            '{ ListReviewedFilesService as Read }',
          )
          .replace('yield* ListReviewedFilesService', 'yield* Read'),
    ],
    [
      'namespace service',
      (source) =>
        source
          .replace('{ ListReviewedFilesService }', '* as Services')
          .replace(
            'yield* ListReviewedFilesService',
            'yield* Services.ListReviewedFilesService',
          ),
    ],
    [
      'worktree access',
      (source) =>
        source.replace(
          'const operation = yield* ListReviewedFilesService;',
          'const access = yield* WorktreeAccess;',
        ),
    ],
  ].map(([state, transform]) => {
    const pure = nativeLaneUseCase(singleLane).replace(
      /    const (?:operation|access|check|refresh) = yield\* [^;]+;\n/g,
      '',
    );
    return {
      state,
      rule: 'lane-only-with-store',
      path: laneFixturePath,
      valid: transform(
        pure.replace(
          '    const keys',
          '    const operation = yield* ListReviewedFilesService;\n    const keys',
        ),
      ),
      invalid: pure,
      errors: 1,
    };
  }),
  ...[
    ['pure unqueued', `yield* lanes.unqueued(() => Effect.void);`],
    ['no lane', 'return;'],
    [
      'shadowed service tag',
      `const ListReviewedFilesService = input; const service = yield* ListReviewedFilesService; ${singleLane}`,
    ],
  ].map(([state, body]) => ({
    state,
    rule: 'lane-only-with-store',
    path: laneFixturePath,
    valid: nativeLaneUseCase(body)
      .replace(
        /    const (?:operation|access|check|refresh) = yield\* [^;]+;\n/g,
        '',
      )
      .replace(state === 'shadowed service tag' ? singleLane : 'NEVER', ''),
    invalid: nativeLaneUseCase(singleLane).replace(
      /    const (?:operation|access|check|refresh) = yield\* [^;]+;\n/g,
      '',
    ),
    errors: 1,
  })),
];

export default [
  {
    rule: 'pending-control-owner',
    path: 'apps/web/src/features/history/views/file-timeline.tsx',
    valid: "import { PendingButton } from '@/shared/views/pending-button';",
    invalid:
      "import { Spinner as RawIndicator } from '@/components/ui/spinner';",
    errors: 1,
  },
  {
    rule: 'pending-control-owner',
    path: 'apps/mobile/src/features/access/views/computer-updates-summary.tsx',
    valid:
      "import { Spinner } from '../../../components/ui/spinner'; export const read = <Spinner />;",
    invalid:
      "import { Spinner as Indicator } from '../../../components/ui/spinner'; import { Item as Row } from '../../../components/ui/item'; export const control = <Row trailing={<Indicator inline />} />;",
    errors: 1,
  },
  {
    rule: 'notification-owner',
    path: 'apps/web/src/features/files/views/file-editor.tsx',
    validPath: 'apps/web/src/shared/views/notify.tsx',
    valid: "import { toast } from '@/components/ui/toast';",
    invalid: "import { toast as rawToast } from '@/components/ui/toast';",
    errors: 1,
  },
  {
    rule: 'notification-owner',
    path: 'apps/web/src/components/ui/extra-notices.tsx',
    valid: "import { notify } from '@/shared/views/notify';",
    invalid: "export * from './toast.tsx';",
    errors: 1,
  },
  {
    rule: 'notification-owner',
    path: 'apps/web/src/components/ui/extra-notices.tsx',
    valid: "import { notify } from '@/shared/views/notify';",
    invalid: "import { toast } from '@ui-sdk/react/toast';",
    errors: 1,
  },
  {
    rule: 'notification-owner',
    path: 'apps/mobile/src/features/projects/views/worktree-actions-sheet.tsx',
    valid:
      "export const view = <Text accessibilityRole='alert'>Could not copy this path.</Text>;",
    invalid:
      "import { ToastAndroid as RawToast } from 'react-native'; export const view = <Text>{'Copied brief'}</Text>;",
    errors: 2,
  },
  ...[
    ['"Save"', 'Save', 'Delete'],
    ["{'Save'}", "{'Save'}", "{'Delete'}"],
    ['{`Save`}', '{`Save`}', '{`Delete`}'],
    [
      '"Save file"',
      '<span>Save</span>{" "}<strong>file</strong>',
      '<span>Delete file</span>',
    ],
    ['"Save"', 'Save <Kbd>{shortcut}</Kbd>', 'Delete <Kbd>{shortcut}</Kbd>'],
    [
      '"Save"',
      'Save <KbdGroup><Kbd>S</Kbd></KbdGroup>',
      'Delete <KbdGroup><Kbd>S</Kbd></KbdGroup>',
    ],
  ].map(([label, valid, invalid]) => ({
    rule: 'web-icon-button-tooltip',
    path: 'apps/web/src/shared/workspace/save-control.tsx',
    valid: `import { Button as Action } from '@/components/ui/button'; import * as Tip from '@/components/ui/tooltip'; import { Kbd, KbdGroup } from '@/components/ui/kbd'; export const control = <Tip.Tooltip><Tip.TooltipTrigger render={<Action size="icon" aria-label=${label} />} /><Tip.TooltipContent>${valid}</Tip.TooltipContent></Tip.Tooltip>;`,
    invalid: `import { Button as Action } from '@/components/ui/button'; import * as Tip from '@/components/ui/tooltip'; import { Kbd, KbdGroup } from '@/components/ui/kbd'; export const control = <Tip.Tooltip><Tip.TooltipTrigger render={<Action size="icon" aria-label=${label} />} /><Tip.TooltipContent>${invalid}</Tip.TooltipContent></Tip.Tooltip>;`,
    errors: 1,
  })),
  ...[
    ['{label}', 'Save'],
    ['"Save"', '{label}'],
    ['"Save"', '<span>{label}</span>'],
    ['"Save"', 'Save<DynamicDescription />'],
    ['"Save"', '  Save  '],
    ['"Save"', '<>Save</>'],
  ].map(([label, content]) => ({
    rule: 'web-icon-button-tooltip',
    path: 'apps/web/src/features/files/views/save-control.tsx',
    valid: `import { Button } from '@/components/ui/button'; import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip'; export const control = <Tooltip><TooltipTrigger render={<Button size="icon" aria-label=${label} />} /><TooltipContent>${content}</TooltipContent></Tooltip>;`,
    invalid: `import { Button } from '@/components/ui/button'; import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip'; export const control = <Tooltip><TooltipTrigger render={<Button size="icon" aria-label="Save" />} /><TooltipContent>Delete</TooltipContent></Tooltip>;`,
    errors: 1,
  })),
  ...[
    '<span className="truncate">path</span>',
    '<span className={cn("min-w-0", "truncate")}>path</span>',
    '<span className={compact ? "truncate" : "block"}>path</span>',
    '<span className={`min-w-0 truncate ${style}`}>path</span>',
    '<span className="md:truncate">path</span>',
    '<span className="[&>span]:truncate"><span>path</span></span>',
    'const labelClass = "min-w-0 truncate"; <span className={labelClass}>path</span>;',
    '<span className={cn({ truncate: compact })}>path</span>',
    'const labelClass = `truncate ${style}`; <span className={labelClass}>path</span>;',
    '<span className="!truncate">path</span>',
    '<span className="truncate!">path</span>',
  ].flatMap((invalid) =>
    [
      'apps/web/src/features/files/views/file-label.tsx',
      'apps/web/src/app/file-label.tsx',
      'apps/web/src/shared/views/file-label.tsx',
    ].map((path) => ({
      rule: 'web-truncated-text',
      path,
      valid: `import { TruncatedText } from '@/shared/views/truncated-text'; export const label = <TruncatedText text={path} />;`,
      invalid,
      errors: 1,
    })),
  ),
  ...[
    'apps/web/src/shared/views/truncated-text.tsx',
    'apps/web/src/components/ui/sidebar.tsx',
    'apps/mobile/src/features/files/views/file-label.tsx',
  ].map((validPath) => ({
    rule: 'web-truncated-text',
    path: 'apps/web/src/features/files/views/file-label.tsx',
    validPath,
    valid: '<span className="truncate">path</span>',
    invalid: '<span className="truncate">path</span>',
    errors: 1,
  })),
  {
    rule: 'web-truncated-text',
    path: 'apps/web/src/shared/views/file-label.tsx',
    valid:
      'const value = "truncate"; export const label = <span aria-label="truncate" className="text-ellipsis">{value}</span>;',
    invalid: '<span className="truncate">path</span>',
    errors: 1,
  },
  ...['icon', 'icon-sm', 'icon-xs', 'icon-lg'].flatMap((size) =>
    [
      `<Button size="${size}" aria-label="Save"><SaveIcon /></Button>`,
      `<Tooltip><TooltipTrigger><Button size="${size}" aria-label="Save"><SaveIcon /></Button></TooltipTrigger><TooltipContent>Save</TooltipContent></Tooltip>`,
      `<Tooltip><TooltipTrigger render={<Button size="${size}" />} /><TooltipContent>Save</TooltipContent></Tooltip>`,
      `<Tooltip><TooltipTrigger render={<Button size="${size}" aria-label="" />} /><TooltipContent>Save</TooltipContent></Tooltip>`,
      `<Tooltip><TooltipTrigger render={<Button size="${size}" aria-label="Save" />} /><TooltipContent /></Tooltip>`,
      `<Tooltip><Button size="${size}" aria-label="Save" /><TooltipTrigger /><TooltipContent>Save</TooltipContent></Tooltip>`,
      `<Tooltip><TooltipTrigger render={<Button size="${size}" aria-label={null} />} /><TooltipContent>Save</TooltipContent></Tooltip>`,
      `<Tooltip><TooltipTrigger render={<Button size="${size}" aria-label={undefined} />} /><TooltipContent>Save</TooltipContent></Tooltip>`,
      `<Tooltip><TooltipTrigger render={<Button size="${size}" aria-label="Save" />} /><TooltipContent><SaveIcon /></TooltipContent></Tooltip>`,
    ].map((invalid) => ({
      rule: 'web-icon-button-tooltip',
      path: 'apps/web/src/features/files/views/save-control.tsx',
      valid: `import { Button } from '@/components/ui/button'; import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip'; export const control = <Tooltip><TooltipTrigger render={<Button size="${size}" aria-label="Save" />}><SaveIcon /></TooltipTrigger><TooltipContent>Save</TooltipContent></Tooltip>;`,
      invalid: `import { Button } from '@/components/ui/button'; import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip'; export const control = ${invalid};`,
      errors: 1,
    })),
  ),
  ...[
    `<Tooltip><TooltipTrigger render={<Button size="icon" aria-label={label}><SaveIcon /></Button>} /><TooltipContent>{label}</TooltipContent></Tooltip>`,
    `<Tooltip><TooltipTrigger render={<DropdownMenuTrigger render={<Button size="icon-sm" aria-label="Actions" />} />}><MoreIcon /></TooltipTrigger><TooltipContent>Actions</TooltipContent></Tooltip>`,
    `<Button size="sm">Save</Button>`,
    `<Tooltip><TooltipTrigger render={<Button size="icon" aria-label="Save" />} /><TooltipContent><span>Save</span></TooltipContent></Tooltip>`,
    `<OtherButton size="icon" />`,
  ].map((valid) => ({
    rule: 'web-icon-button-tooltip',
    path: 'apps/web/src/features/files/views/save-control.tsx',
    valid: `import { Button } from '@/components/ui/button'; import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip'; export const control = ${valid};`,
    invalid: `import { Button } from '@/components/ui/button'; export const control = <Button size="icon" aria-label="Save" />;`,
    errors: 1,
  })),
  {
    rule: 'web-icon-button-tooltip',
    path: 'apps/web/src/features/files/views/save-control.tsx',
    valid: `import { Button as Action } from '@/components/ui/button'; import * as Tip from '@/components/ui/tooltip'; export const control = <Tip.Tooltip><Tip.TooltipTrigger render={<Action size={'icon-sm'} aria-label="Save" />} /><Tip.TooltipContent>Save</Tip.TooltipContent></Tip.Tooltip>;`,
    invalid: `import { Button as Action } from '@/components/ui/button'; export const control = <Action size={'icon-sm'} aria-label="Save" />;`,
    errors: 1,
  },
  ...["compact ? 'icon-xs' : 'xs'", "suggested ? 'sm' : 'icon-sm'"].map(
    (size) => ({
      rule: 'web-icon-button-tooltip',
      path: 'apps/web/src/features/files/views/save-control.tsx',
      valid: `import { Button } from '@/components/ui/button'; import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip'; export const control = <Tooltip><TooltipTrigger render={<Button size={${size}} aria-label="Save" />} /><TooltipContent>Save</TooltipContent></Tooltip>;`,
      invalid: `import { Button } from '@/components/ui/button'; export const control = <Button size={${size}} aria-label="Save" />;`,
      errors: 1,
    }),
  ),
  {
    rule: 'web-icon-button-tooltip',
    path: 'apps/web/src/features/files/views/save-control.tsx',
    validPath: 'apps/web/src/components/ui/button.tsx',
    valid: `import { Button } from '@/components/ui/button'; export const control = <Button size="icon" />;`,
    invalid: `import { InputGroupButton } from '@/components/ui/input-group'; export const control = <InputGroupButton size="icon-xs" aria-label="Next" />;`,
    errors: 1,
  },
  ...[
    `import { tool } from './development-settings';`,
    `import './development-settings';`,
    `export { tool } from './development-settings';`,
    `export * from './development-tools/index';`,
    `const tool = import('./development-settings');`,
    `const tool = __DEV__ ? null : import('./development-settings');`,
    `const tool = require('./development-settings');`,
    `const tool = __DEV__ && require('./development-settings');`,
    `const tool = import.meta.env.DEV || import('./development-settings');`,
  ].map((invalid) => ({
    rule: 'development-imports',
    path: 'apps/mobile/src/features/access/views/settings-screen.tsx',
    valid: `const Tool = __DEV__ ? lazy(() => import('./development-settings')) : () => null;`,
    invalid,
    errors: 1,
  })),
  ...[
    `const tool = import.meta.env.DEV ? import('./development-tools') : null;`,
    `if (__DEV__) { void import('./development-tools'); }`,
    `const tool = __DEV__ && enabled && import('./development-tools');`,
    `import type { Tool } from './development-tools';`,
    `import { type Tool } from './development-tools';`,
    `export type { Tool } from './development-tools';`,
    `export { type Tool } from './development-tools';`,
    `import { tool } from './settings';`,
  ].map((valid) => ({
    rule: 'development-imports',
    path: 'apps/web/src/features/access/views/settings-screen.tsx',
    valid,
    invalid: `import { tool } from './development-tools';`,
    errors: 1,
  })),
  ...[
    'apps/mobile/src/features/access/views/development-settings.tsx',
    'apps/mobile/src/features/access/views/development-tools/settings.tsx',
    'apps/mobile/src/features/access/views/settings.spec.tsx',
    'apps/mobile/spec/bundle.spec.ts',
  ].map((validPath) => ({
    rule: 'development-imports',
    path: 'apps/desktop/src/settings.ts',
    validPath,
    valid: `import { tool } from './development-tools';`,
    invalid: `import { tool } from './development-tools';`,
    errors: 1,
  })),
  ...[
    'apps/mobile/src/app/(settings)/component-library.tsx',
    'apps/mobile/src/app/(development-tools)/index.tsx',
    'apps/mobile/src/app/(settings)/development-library.tsx',
    'apps/mobile/src/app/(settings)/component.spec.tsx',
  ].flatMap((path) =>
    [
      `import { Tool } from '../../features/development-tools';`,
      `export { Tool as default } from '../../features/development-tools';`,
      `const Tool = import('../../features/development-tools');`,
    ].map((invalid) => ({
      rule: 'development-imports',
      path,
      valid: `const Tool = __DEV__ ? lazy(() => import('../../features/development-tools')) : () => null;`,
      invalid,
      errors: 1,
    })),
  ),
  ...nativeLaneCases,
  ...[
    [
      'domain input',
      (source) =>
        source.replace(
          "'@porcelain/contracts/shared'",
          "'@porcelain/projects/models'",
        ),
    ],
    [
      'inline input',
      (source) =>
        source.replace(
          'input: WorktreeParams',
          'input: { worktreeId: string }',
        ),
    ],
    [
      'mixed intersection',
      (source) =>
        source.replace(
          'input: WorktreeParams',
          'input: WorktreeParams & { extra: string }',
        ),
    ],
    [
      'mixed union',
      (source) =>
        source.replace(
          'input: WorktreeParams',
          'input: WorktreeParams | { extra: string }',
        ),
    ],
    [
      'local type alias',
      (source) =>
        source
          .replace('input: WorktreeParams', 'input: LocalInput')
          .replace(
            'export class RuleFixtureUseCase',
            'type LocalInput = WorktreeParams; export class RuleFixtureUseCase',
          ),
    ],
    [
      'shadowed type',
      (source) =>
        source.replace(
          'export class RuleFixtureUseCase',
          'namespace Local { type WorktreeParams = { different: string }; export class RuleFixtureUseCase',
        ) + '}',
    ],
  ].map(([state, transform]) => ({
    state,
    rule: 'use-case-input-is-contract',
    path: laneFixturePath,
    valid: nativeLaneUseCase('return;'),
    invalid: transform(nativeLaneUseCase('return;')),
    errors: 1,
  })),
  ...[
    [
      'aliased contract',
      (source) =>
        source
          .replace('{ WorktreeParams }', '{ WorktreeParams as Params }')
          .replace('input: WorktreeParams', 'input: Params'),
    ],
    [
      'namespace contract and Context',
      (source) =>
        source
          .replace('{ WorktreeParams }', '* as Contracts')
          .replace('input: WorktreeParams', 'input: Contracts.WorktreeParams')
          .replace('{ Context, Effect, Layer }', '{ Effect, Layer }')
          .replace(
            "import { Effect, Layer } from 'effect';",
            "import { Effect, Layer } from 'effect'; import * as Native from 'effect';",
          )
          .replace('Context.Service<', 'Native.Context.Service<'),
    ],
    [
      'contract intersection',
      (source) =>
        source.replace(
          'input: WorktreeParams',
          'input: WorktreeParams & WorktreeParams',
        ),
    ],
    [
      'contract union',
      (source) =>
        source.replace(
          'input: WorktreeParams',
          'input: WorktreeParams | WorktreeParams',
        ),
    ],
    ['no input', (source) => source.replace('input: WorktreeParams', '')],
    [
      'internal port input',
      (source) =>
        source.replace(
          "'@porcelain/contracts/shared'",
          "'@porcelain/projects/models'",
        ),
    ],
  ].map(([state, transform]) => ({
    state,
    rule: 'use-case-input-is-contract',
    path: laneFixturePath,
    validPath:
      state === 'internal port input'
        ? 'apps/server/src/use-cases/projects/check-worktree.ts'
        : laneFixturePath,
    valid: transform(nativeLaneUseCase('return;')),
    invalid: nativeLaneUseCase('return;').replace(
      'input: WorktreeParams',
      'input: { worktreeId: string }',
    ),
    errors: 1,
  })),
  ...nativeLaneCases
    .filter((entry) =>
      ['run work', 'access write', 'access read'].includes(entry.state),
    )
    .flatMap((entry) =>
      [aliasLaneCapabilities, namespaceLaneCapabilities].map((transform) => ({
        ...entry,
        state: `${String(entry.state)} import identity`,
        valid: transform(entry.valid),
        invalid: transform(entry.invalid),
      })),
    ),
  ...[
    [
      'shadowed yielded receiver',
      (source) =>
        source.replace(
          'function* (input) {',
          'function* (input) { const events = { inventoryChanged: () => Effect.void };',
        ),
    ],
    [
      'shadowed capability tag',
      (source) =>
        source.replace(
          'const events = yield* EventPublisher;',
          'const EventPublisher = input; const events = yield* EventPublisher;',
        ),
    ],
    [
      'unrelated capability import',
      (source) =>
        source.replace(
          '../../ports/event-publisher.ts',
          '../../ports/unrelated.ts',
        ),
    ],
  ].map(([state, transform]) => ({
    state,
    rule: 'events-after-lane',
    path: laneFixturePath,
    valid: transform(eventInLane),
    invalid: eventInLane,
    errors: 1,
  })),
  {
    state: 'const aliases preserve capability identity',
    rule: 'events-after-lane',
    path: laneFixturePath,
    valid: nativeLaneUseCase(`${singleLane} yield* events.inventoryChanged();`),
    invalid: eventInLane
      .replace(
        'const events = yield* EventPublisher;',
        'const Publisher = EventPublisher; const original = yield* Publisher; const events = original;',
      )
      .replace(
        'const lanes = yield* Lanes;',
        'const originalLane = yield* Lanes; const lanes = originalLane;',
      ),
    errors: 1,
  },
  ...[
    [
      'shadowed lane receiver',
      (source) =>
        source.replace("() => lanes.run('two'", "(lanes) => lanes.run('two'"),
    ],
    [
      'shadowed lane import',
      (source) =>
        source.replace(
          'const lanes = yield* Lanes;',
          'const Lanes = input; const lanes = yield* Lanes;',
        ),
    ],
    [
      'unrelated lane import',
      (source) =>
        source.replace('../../runtime/lanes.ts', '../../runtime/unrelated.ts'),
    ],
  ].map(([state, transform]) => {
    const invalid = nativeLaneUseCase(
      `yield* lanes.run('one', 'write', () => lanes.run('two', 'write', ${laneWork}));`,
    );
    return {
      state,
      rule: 'no-nested-lane',
      path: laneFixturePath,
      valid: transform(invalid),
      invalid,
      errors: 1,
    };
  }),
  ...[true, false].map((value) => ({
    rule: 'spec-asserts',
    path: 'packages/projects/src/rules/derive-project-name.spec.ts',
    valid:
      "it('answers the project name', () => { expect(derive('/srv/app')).toBe('app'); });",
    invalid: `it('answers the project name', () => { expect(${value}).toBe(${value}); });`,
    errors: 2,
  })),
  ...[
    ['apps/server/src/runtime/handle.ts', 1],
    ['packages/git/src/shared/dtos/handle.ts', 1],
    ['apps/server/src/runtime/handle.spec.ts', 0],
    ['packages/client/src/shared/api/handle.ts', 0],
    ['apps/server/src/ports/handle.ts', 0],
    ['packages/git/src/shared/interfaces/handle.ts', 0],
  ].map(([path, errors]) => ({
    rule: 'interfaces-only-in-ports',
    path: 'apps/server/src/runtime/handle.ts',
    validPath: path,
    valid:
      errors === 0
        ? 'export type Handle = { close(): void };'
        : 'export type Handle = { readonly name: string };',
    invalid: 'export type Handle = { close(): void };',
    errors: 1,
  })),
  {
    rule: 'interfaces-only-in-ports',
    path: 'apps/server/src/runtime/handle.ts',
    valid:
      "declare module 'remote-handle' { interface Handle { close(): void; } }",
    invalid: 'export interface Handle { close(): void; }',
    errors: 1,
  },
  {
    rule: 'naming',
    path: 'packages/reviews/spec/fakes/in-memory-comment-seen-store.ts',
    valid:
      'export class InMemoryCommentSeenStore { private readonly seen = new Map<string, number>(); }',
    invalid:
      'export class InMemoryCommentSeenStore { private readonly seenStore = new Map<string, number>(); }',
    errors: 1,
  },

  ...[
    'packages/client/src/features/reviews/rules/proof.ts',
    'apps/mobile/src/shared/rules/order.ts',
  ].flatMap((path) =>
    ['toSorted', 'toReversed', 'toSpliced', 'with'].map((method) => ({
      rule: 'hermes-array-methods',
      path,
      valid: 'const ordered = [...items].sort();',
      invalid: `const ordered = items.${method}();`,
      errors: 1,
    })),
  ),
  {
    rule: 'writable-reads-what-it-sets',
    path: 'packages/client/src/features/projects/commands/projects.ts',
    valid: `import { Atom } from 'effect/reactivity';
export const refreshInventories = Atom.family((connections: readonly string[]) =>
  Atom.writable(
    (get) => connections.map((connection) => get(refreshInventory(connection))),
    (context, _input: void) => {
      for (const connection of connections)
        context.set(refreshInventory(connection), undefined);
    },
  ),
);`,
    invalid: `import { Atom } from 'effect/reactivity';
export const refreshInventories = Atom.family((connections: readonly string[]) =>
  Atom.writable(
    () => undefined,
    (context, _input: void) => {
      for (const connection of connections)
        context.set(refreshInventory(connection), undefined);
    },
  ),
);`,
    errors: 1,
  },
  {
    rule: 'writable-reads-what-it-sets',
    path: 'packages/client/src/features/projects/commands/projects.ts',
    valid: `import { Atom } from 'effect/reactivity';
export const saveBoth = Atom.writable(
  (get) => [get(save), get.mount(publish)],
  (ctx, _input: void) => {
    ctx.set(save, undefined);
    ctx.set(publish, undefined);
  },
);`,
    invalid: `import { Atom } from 'effect/reactivity';
export const saveBoth = Atom.writable(
  (get) => get(save),
  (ctx, _input: void) => {
    ctx.set(save, undefined);
    ctx.set(publish, undefined);
  },
);`,
    errors: 1,
  },
  {
    rule: 'mobile-tabs-are-the-anchor',
    path: 'apps/mobile/src/app/+not-found.tsx',
    valid:
      "import { useFocusEffect, useRouter } from 'expo-router'; import { tabHref } from '../shared/rules/tab-href'; export default function NotFound() { const router = useRouter(); useFocusEffect(() => { router.dismissTo(tabHref('walkthrough')); }); return null; }",
    invalid:
      'import { Redirect } from \'expo-router\'; export default function NotFound() { return <Redirect href="/(tabs)/(walkthrough)/walkthrough" />; }',
    errors: 1,
  },
  {
    rule: 'mobile-tabs-are-the-anchor',
    path: 'apps/mobile/src/app/(settings)/open/probe.tsx',
    valid:
      "import { Redirect, useRouter } from 'expo-router'; export const Pair = () => <Redirect href='/pair-computer' />; export const usePair = () => { const router = useRouter(); return (path) => { router.replace('/pair-computer'); return path.replace('/(tabs)', ''); }; };",
    invalid:
      "import { Redirect, useRouter } from 'expo-router'; import { tabHref } from '../../../shared/rules/tab-href'; export const Back = () => <Redirect href={tabHref('files')} />; export const useBack = () => { const router = useRouter(); return () => router.replace({ pathname: `/(tabs)/(files)/files` }); };",
    errors: 2,
  },
  {
    rule: 'mobile-system-chrome',
    path: 'apps/mobile/src/features/files/views/file-screen.tsx',
    valid:
      "import { Host } from '@expo/ui'; export const chrome = <Host matchContents style={{ flex: 1 }} />;",
    invalid:
      "import { Host } from '@expo/ui'; export const chrome = <Host style={{ width: 200, height: 40 }} />;",
    errors: 1,
  },
  {
    rule: 'mobile-system-chrome',
    path: 'apps/mobile/src/features/history/views/commit-parent-menu.android.tsx',
    valid:
      "import { Host } from '@expo/ui/jetpack-compose'; export const chrome = <Host matchContents />;",
    invalid:
      "import { Host } from '@expo/ui/jetpack-compose'; export const chrome = <Host style={{ height: 40 }} />;",
    errors: 1,
  },
  {
    rule: 'mobile-system-chrome',
    path: 'apps/mobile/src/shell/tablet-split.ios.tsx',
    valid:
      "import { frame } from '@expo/ui/swift-ui/modifiers'; export const fill = frame({ maxWidth: Infinity, alignment: 'leading' });",
    invalid:
      "import { frame } from '@expo/ui/swift-ui/modifiers'; export const fill = frame({ maxWidth: 320 });",
    errors: 1,
  },
  {
    rule: 'mobile-system-chrome',
    path: 'apps/mobile/src/shell/tablet-split.ios.tsx',
    valid:
      "import { frame } from '@expo/ui/swift-ui/modifiers'; export const fill = frame({ alignment: 'leading' });",
    invalid:
      "import { frame } from '@expo/ui/swift-ui/modifiers'; export const fill = [frame({ idealWidth: 200 }), frame({ idealHeight: 40 })];",
    errors: 2,
  },
  {
    rule: 'mobile-system-chrome',
    path: 'apps/mobile/src/shell/tablet-split.ios.tsx',
    valid:
      "import { frame } from '@expo/ui/swift-ui/modifiers'; export function fill() { return frame({ maxWidth: Infinity }); }",
    invalid:
      "import { frame } from '@expo/ui/swift-ui/modifiers'; export function fill(Infinity) { return frame({ maxWidth: Infinity }); }",
    errors: 1,
  },
  {
    rule: 'web-design-tokens',
    path: 'apps/mobile/src/features/files/views/file-screen.tsx',
    valid:
      'export const view = <ScrollView contentContainerStyle={{ flexGrow: 1 }} columnWrapperStyle={{ flex: 1 }} />;',
    invalid:
      'export const view = <ScrollView contentContainerStyle={{ padding: 16 }} columnWrapperStyle={{ gap: 8 }} />;',
    errors: 2,
  },
  {
    rule: 'web-design-tokens',
    path: 'apps/mobile/src/features/files/views/file-screen.tsx',
    valid:
      'export const View2 = ({ inset }) => <View style={{ padding: inset, width: inset * 2 }} />;',
    invalid:
      'const PAD = 16; const WIDE = PAD * 2; export const view = <View style={{ padding: PAD, width: WIDE, height: 10 * 2, margin: -(4 + 4) }} />;',
    errors: 4,
  },
  {
    rule: 'web-readable-times',
    path: 'apps/mobile/src/features/history/views/probe-time.tsx',
    valid:
      "export const At = ({ at, lines }) => <Text>{absoluteTime(at)} {lines.toLocaleString()} {new Date(at).toLocaleString(undefined, { dateStyle: 'medium' })}</Text>;",
    invalid:
      "export const At = ({ at }) => <Text>{new Date(at).toLocaleString()} {new Date(at).toLocaleTimeString()} {new Date(at).toLocaleDateString('en-US')}</Text>;",
    errors: 3,
  },
  {
    rule: 'web-selection-keeps-weight',
    path: 'apps/web/src/features/history/views/probe-row.tsx',
    valid:
      "export const Row = ({ selected, title }) => <span className={cn('font-medium', selected && 'bg-selection text-foreground', title ? 'font-semibold' : 'font-normal')} />;",
    invalid:
      "export const Row = ({ selected, active, head }) => <span className={cn('font-normal aria-pressed:font-medium', selected && 'font-semibold', active ? 'bg-selection font-medium' : 'text-muted-foreground', (head || selected) && 'font-bold')} />;",
    errors: 4,
  },
  {
    rule: 'web-selection-keeps-weight',
    path: 'apps/web/src/components/ui/probe-menu.tsx',
    valid:
      "export const item = 'flex file:font-medium md:font-semibold data-active:bg-accent';",
    invalid:
      "export const item = 'flex data-active:font-medium group-data-[state=open]/menu:font-semibold';",
    errors: 1,
  },
  {
    rule: 'web-selection-keeps-weight',
    path: 'apps/mobile/src/features/files/views/probe-row.tsx',
    valid:
      "export const Row = ({ item, quiet, size }) => <Text className={item.current ? 'text-foreground' : 'text-muted-foreground'}><Text weight={quiet ? 'normal' : 'medium'} /><Text weight={size === 'sm' ? 'medium' : 'semibold'} /></Text>;",
    invalid:
      "export const Row = ({ item, value, option, selected }) => <Text className={item.current ? 'font-semibold text-foreground' : 'text-muted-foreground'}><Text className={value === option.value ? 'font-semibold' : undefined} /><Text weight={selected ? 'semibold' : 'medium'} /><Text className={cn({ 'font-bold': selected })} /></Text>;",
    errors: 4,
  },
  {
    rule: 'web-no-loading-placeholders',
    path: 'apps/web/src/features/files/views/probe-view.tsx',
    valid:
      'export const view = <span aria-busy className="my-3 block aspect-video max-w-120" />;',
    invalid:
      'export const view = <span aria-busy className="my-3 block aspect-video max-w-120 animate-pulse rounded-lg bg-muted" />;',
    errors: 1,
  },
  {
    rule: 'web-no-loading-placeholders',
    path: 'apps/web/src/components/ui/skeleton.tsx',
    valid: "export const className = 'rounded-md bg-muted';",
    invalid:
      "export const className = cn('animate-pulse rounded-md bg-muted', extra);",
    errors: 1,
  },
  {
    rule: 'web-no-loading-placeholders',
    path: 'apps/mobile/src/features/files/views/file-screen.tsx',
    valid: 'export const view = <View className="h-6 w-24" />;',
    invalid:
      'export const view = <View className={`h-6 ${wide} animate-pulse`} />;',
    errors: 1,
  },
  {
    rule: 'web-motion-tokens',
    path: 'apps/web/src/features/workspace/views/review-sidebar.tsx',
    valid:
      "export const panel = <aside title='ease-of-use' className='transition-opacity duration-base ease-out data-closed:duration-fast' />;",
    invalid:
      "export const panel = <aside className='transition-opacity duration-150' />;",
    errors: 1,
  },
  {
    rule: 'web-motion-tokens',
    path: 'apps/web/src/features/workspace/views/review-sidebar.tsx',
    valid:
      "export const panel = <aside className='transition-[left,width] duration-slow ease-in-out' />;",
    invalid:
      "export const panel = <aside className='transition-[left,width] duration-slow ease-linear' />;",
    errors: 1,
  },
  {
    rule: 'web-motion-tokens',
    path: 'apps/web/src/features/workspace/views/review-sidebar.tsx',
    valid:
      "export const panel = <aside className='[transition:transform_var(--transition-duration-slower)_var(--ease-out)]' />;",
    invalid:
      "export const panel = <aside className='[transition:transform_500ms]' />;",
    errors: 1,
  },
  {
    rule: 'web-motion-tokens',
    path: 'apps/web/src/features/workspace/views/review-sidebar.tsx',
    valid:
      "export const panel = <aside className='transition-opacity ease-out' />;",
    invalid:
      "export const panel = <aside className='[transition-timing-function:cubic-bezier(0.22,1,0.36,1)]' />;",
    errors: 1,
  },
  {
    rule: 'web-motion-tokens',
    path: 'apps/web/src/features/workspace/views/review-sidebar.tsx',
    valid:
      "export const panel = <aside className='rounded-xs before:rounded-[inherit]' />;",
    invalid:
      "export const panel = <aside className='rounded-[calc(var(--radius-sm)-2px)]' />;",
    errors: 1,
  },
  {
    rule: 'web-motion-tokens',
    path: 'apps/web/src/features/workspace/views/review-sidebar.tsx',
    valid:
      "export const panel = <aside style={{ transition: 'opacity var(--transition-duration-fast) var(--ease-out)' }} />;",
    invalid:
      "export const panel = <aside style={{ transition: 'opacity 300ms ease' }} />;",
    errors: 1,
  },
  {
    rule: 'web-motion-tokens',
    path: 'apps/mobile/src/components/ui/side-drawer.tsx',
    valid:
      "import { withTiming } from 'react-native-reanimated'; import { duration } from './motion'; export const slide = (to) => withTiming(to, { duration: duration.slow });",
    invalid:
      "import { withTiming } from 'react-native-reanimated'; const SLIDE_MS = 220; export const slide = (to) => withTiming(to, { duration: SLIDE_MS });",
    errors: 1,
  },
  {
    rule: 'web-motion-tokens',
    path: 'apps/mobile/src/components/ui/side-drawer.tsx',
    valid:
      "import { withSpring } from 'react-native-reanimated'; import { settle } from './motion'; export const slide = (to) => withSpring(to, settle);",
    invalid:
      "import { withSpring } from 'react-native-reanimated'; export const slide = (to) => withSpring(to, { damping: 20, stiffness: 180 });",
    errors: 2,
  },
  {
    rule: 'web-motion-tokens',
    path: 'apps/mobile/src/components/ui/side-drawer.tsx',
    valid:
      "import { withDelay } from 'react-native-reanimated'; import { pendingDelay } from './motion'; export const later = (to) => withDelay(pendingDelay, to);",
    invalid:
      "import { withDelay } from 'react-native-reanimated'; export const later = (to) => withDelay(400, to);",
    errors: 1,
  },
  {
    rule: 'web-motion-tokens',
    path: 'apps/mobile/src/components/ui/side-drawer.tsx',
    valid:
      "import { Effect, Schedule } from 'effect'; import { duration } from './motion'; export const wait = [Effect.delay('1 second'), Schedule.delay('2 seconds'), FadeIn.duration(duration.base)];",
    invalid:
      "import { FadeIn } from 'react-native-reanimated'; export const enter = FadeIn.duration(200).delay(50);",
    errors: 2,
  },
  {
    rule: 'web-motion-tokens',
    validPath: 'apps/mobile/src/components/ui/motion.ts',
    path: 'apps/mobile/src/components/ui/spinner.tsx',
    valid:
      "export const curve = 'cubic-bezier(0.22, 1, 0.36, 1)'; export const settle = { dampingRatio: 1, duration: 300 } as const;",
    invalid:
      "const appear = { animationDuration: '150ms', animationDelay: 400 } as const; export const view = <Animated.View style={appear} />;",
    errors: 2,
  },
  {
    rule: 'web-interface-copy',
    path: 'apps/web/src/features/files/views/probe-view.tsx',
    valid:
      'export const View = ({ from, to }) => <form><p>Saved. Pick a file, then open it.</p><span>{from} → {to}</span><span>—</span><span>Lines 1–3</span><Button type="submit" aria-label="Save password">Save password</Button></form>;',
    invalid:
      'export const View = () => <form><p>Saved — pick a file.</p><Button>Submit</Button><a aria-label="Learn more">Read the docs →</a><p>{\'A seamless review\'}</p></form>;',
    errors: 5,
  },
  {
    rule: 'web-interface-copy',
    path: 'packages/client/src/features/files/rules/probe.ts',
    valid:
      "export const title = (name) => `${name} · Porcelain`; export const separator = ' - ';",
    invalid:
      "export const failure = 'Porcelain could not leverage the cache.';",
    errors: 1,
  },
  {
    rule: 'web-interface-copy',
    path: 'apps/mobile/src/features/git-actions/views/probe-menu.tsx',
    valid:
      "export const choices = (label, reason) => [{ id: 'a - b', label: reason ? `${label}: ${reason}` : label, description: 'Pull from origin.' }];",
    invalid:
      "export const choices = (label, reason) => [{ label: reason ? `${label} — ${reason}` : label }, { title: 'OK' }, { description: busy ? 'Open the file →' : 'Wait' }];",
    errors: 3,
  },
  {
    rule: 'web-no-side-accents',
    path: 'apps/web/src/features/files/views/probe-view.tsx',
    valid:
      'export const View = () => <><aside className="md:border-l" /><nav className="border-r border-border" /><blockquote className="border-l border-control pl-4 text-muted-foreground" /><button className="rounded-l-none border-l-0 border-input" /><i className="data-vertical:border-l data-vertical:border-l-transparent" /><div className="border border-brand/25 bg-brand-soft" /><i className="absolute inset-y-0 left-0 w-px bg-border" /></>;',
    invalid:
      'export const View = ({ on }) => <><div className="border-l-2 pl-4" /><div className="md:border-l border-brand" /><div className="border-r-(--tone)" /><div className={`shadow-[inset_2px_0_0_var(--brand)] ${on}`} /><i className="absolute inset-y-0 left-0 w-0.5 bg-brand" /><p className="before:absolute before:inset-y-1 before:left-0 before:w-1 before:bg-warn" /></>;',
    errors: 6,
  },
  {
    rule: 'web-no-eyebrows',
    path: 'apps/web/src/app/probe-dialog.tsx',
    valid:
      'export const Heading = () => <h3 className="mb-1 text-xs font-medium text-muted-foreground" />; export const kbd = \'uppercase font-mono\';',
    invalid:
      'export const Heading = () => <h3 className="text-xs tracking-wide uppercase" />; export const label = `md:uppercase md:tracking-widest`;',
    errors: 2,
  },
  {
    rule: 'web-no-eyebrows',
    path: 'apps/mobile/src/features/files/views/probe-screen.tsx',
    valid: 'export const Label = () => <Text className="text-caption" />;',
    invalid:
      'export const Label = () => <Text className="text-caption uppercase tracking-[0.2em]" />;',
    errors: 1,
  },
  {
    rule: 'web-views-no-iife',
    path: 'apps/web/src/features/files/views/probe-view.tsx',
    valid:
      "function label(open) { if (open) return 'Close'; return 'Open'; } export const View = ({ open }) => <span>{label(open)}</span>;",
    invalid:
      "export const View = ({ open }) => <span>{(() => { if (open) return 'Close'; return 'Open'; })()}</span>;",
    errors: 1,
  },
  {
    rule: 'web-views-no-iife',
    path: 'apps/mobile/src/features/files/views/probe-view.tsx',
    valid:
      'function Status({ open }) { if (open) return <Text>Close</Text>; return <Text>Open</Text>; } export const View = ({ open }) => <Box><Status open={open} /></Box>;',
    invalid:
      "export const View = ({ open }) => { const text = (function () { if (open) return 'Close'; return 'Open'; })(); return <Text>{text}</Text>; };",
    errors: 1,
  },
  {
    rule: 'web-views-no-iife',
    path: 'apps/web/src/app/probe-shell.tsx',
    valid:
      'export const Shell = ({ items }) => <ul>{items.map((item) => <li key={item}>{item}</li>)}</ul>;',
    invalid:
      'export const Shell = ({ items }) => <ul>{(() => items.map((item) => <li key={item}>{item}</li>))()}</ul>;',
    errors: 1,
  },
  {
    rule: 'web-views-no-iife',
    path: 'apps/mobile/src/shell/probe-shell.tsx',
    valid:
      'export const Shell = () => { const title = pick(); return <Text>{title}</Text>; };',
    invalid: 'export const Shell = () => <Text>{(() => pick())()}</Text>;',
    errors: 1,
  },
  {
    rule: 'mobile-system-chrome',
    path: 'apps/mobile/src/shell/tablet-split.ios.tsx',
    valid:
      "import { frame } from '@expo/ui/swift-ui/modifiers'; export function local(frame) { return frame({ width: 44 }); }",
    invalid:
      "import { frame } from '@expo/ui/swift-ui/modifiers'; export function local() { return frame({ width: 44 }); }",
    errors: 1,
  },
  {
    rule: 'mobile-system-chrome',
    path: 'apps/mobile/src/shell/tablet-split.ios.tsx',
    valid:
      "import * as M from '@expo/ui/swift-ui/modifiers'; export function local(M) { return M.frame({ width: 44 }); }",
    invalid:
      "import * as M from '@expo/ui/swift-ui/modifiers'; export function local() { return M.frame({ width: 44 }); }",
    errors: 1,
  },
  {
    rule: 'web-design-tokens',
    path: 'apps/mobile/src/shell/tablet-split.ios.tsx',
    valid:
      'const style = [{ flex: 1 }]; export const view = <View style={style} />;',
    invalid:
      'const style = [{ width: 44 }]; export const view = <View style={style} />;',
    errors: 1,
  },
  {
    rule: 'web-design-tokens',
    path: 'apps/mobile/src/features/files/views/file-screen.tsx',
    valid: 'export const view = <View style={[active && { opacity: 0.5 }]} />;',
    invalid:
      'export const view = <View style={[active && { padding: 13 }]} />;',
    errors: 1,
  },
  {
    rule: 'web-design-tokens',
    path: 'apps/mobile/src/features/files/views/file-screen.tsx',
    valid:
      'export const view = <View style={{ transform: [{ scale: 2 }], aspectRatio: 1, flexGrow: 1 }} />;',
    invalid:
      'export const view = <View style={{ transform: [{ translateY: 13 }], shadowOffset: { width: 2 } }} />;',
    errors: 2,
  },
  {
    rule: 'mobile-system-chrome',
    path: 'apps/mobile/src/shell/tablet-split.ios.tsx',
    valid:
      "import { Host } from '@expo/ui/swift-ui'; const style = [{ flex: 1 }]; export const chrome = <Host style={style} />;",
    invalid:
      "import { Host } from '@expo/ui/swift-ui'; const style = [{ width: SIZE }]; export const chrome = <Host style={style} />;",
    errors: 1,
  },
  {
    rule: 'mobile-system-chrome',
    path: 'apps/mobile/src/shell/tablet-split.ios.tsx',
    valid:
      "import { Host } from '@expo/ui/swift-ui'; export const chrome = <Host style={[active && { flex: 1 }]} />;",
    invalid:
      "import { Host } from '@expo/ui/swift-ui'; export const chrome = <Host style={[active && { width: 44 }]} />;",
    errors: 1,
  },
  {
    rule: 'web-design-tokens',
    path: 'apps/mobile/src/features/files/views/file-screen.tsx',
    valid:
      "export const view = <View style={{ flex: 1, opacity: 0.5, zIndex: 2, width: '100%' }} />;",
    invalid: 'export const view = <View style={{ width: 44, padding: 13 }} />;',
    errors: 2,
  },
  {
    rule: 'web-design-tokens',
    path: 'apps/mobile/src/shell/tablet-split.ios.tsx',
    valid:
      "export const view = <View style={{ flex: 1, opacity: 0.5, zIndex: 2, width: '100%' }} />;",
    invalid: 'export const view = <View style={{ width: 44, padding: 13 }} />;',
    errors: 2,
  },
  {
    rule: 'web-design-tokens',
    path: 'apps/mobile/src/features/files/views/file-screen.tsx',
    valid:
      'export const view = <View style={[{ flex: 1 }, { opacity: 0.5 }]} />;',
    invalid:
      'export const view = <View style={[{ marginTop: -4 }, { borderRadius: 13 }, { gap: 5 }]} />;',
    errors: 3,
  },
  {
    rule: 'web-design-tokens',
    path: 'apps/mobile/src/features/files/views/file-screen.tsx',
    valid: 'export const view = <View style={{ height: 44, padding: 13 }} />;',
    invalid:
      'export const view = <View style={{ height: 44, padding: 13 }} />;',
    errors: 2,
    validPath: 'apps/mobile/src/components/ui/button.tsx',
  },
  {
    rule: 'mobile-system-chrome',
    path: 'apps/mobile/src/shell/tablet-split.ios.tsx',
    valid:
      'function frame(options) { return options; } export const size = frame({ width: 44 });',
    invalid:
      "import { frame as box } from '@expo/ui/swift-ui/modifiers'; export const size = box({ width: 44 });",
    errors: 1,
  },
  {
    rule: 'mobile-system-chrome',
    path: 'apps/mobile/src/shell/tablet-split.ios.tsx',
    valid:
      "import * as M from '@expo/ui/swift-ui/modifiers'; export const size = M.frame({ alignment: 'center' });",
    invalid:
      "import * as M from '@expo/ui/swift-ui/modifiers'; export const size = M.frame({ width: SIZE });",
    errors: 1,
  },
  {
    rule: 'mobile-system-chrome',
    path: 'apps/mobile/src/shell/tablet-split.ios.tsx',
    valid:
      "import { font as text } from '@expo/ui/swift-ui/modifiers'; export const size = text({ weight: 'bold' });",
    invalid:
      "import { font as text } from '@expo/ui/swift-ui/modifiers'; export const size = text({ size: SIZE });",
    errors: 1,
  },
  {
    rule: 'mobile-system-chrome',
    path: 'apps/mobile/src/shell/tablet-split.ios.tsx',
    valid:
      "import { Host as NativeHost } from '@expo/ui/swift-ui'; export const chrome = <NativeHost style={[{ flex: 1 }, { width: '100%' }]} />;",
    invalid:
      "import { Host as NativeHost } from '@expo/ui/swift-ui'; export const chrome = <NativeHost style={[{ width: 44 }]} />;",
    errors: 1,
  },
  {
    rule: 'mobile-system-chrome',
    path: 'apps/mobile/src/shell/tablet-split.ios.tsx',
    valid:
      "import * as UI from '@expo/ui/swift-ui'; export const chrome = <UI.Host style={{ flex: 1 }} />;",
    invalid:
      "import * as UI from '@expo/ui/swift-ui'; export const chrome = <UI.Host style={[{ height: SIZE }]} />;",
    errors: 1,
  },
  {
    rule: 'mobile-system-chrome',
    path: 'apps/mobile/src/shell/tablet-split.ios.tsx',
    valid:
      'export const chrome = <Stack.Toolbar.View hidesSharedBackground={false} />;',
    invalid:
      'export const chrome = <Stack.Toolbar.View hidesSharedBackground={true} />;',
    errors: 1,
  },
  {
    rule: 'mobile-system-chrome',
    path: 'apps/mobile/src/shell/tablet-split.ios.tsx',
    valid:
      'export const chrome = <Stack.Toolbar.View hidesSharedBackground={false} />;',
    invalid:
      'export const chrome = <Stack.Toolbar.View hidesSharedBackground={hidden} />;',
    errors: 1,
  },
  {
    rule: 'mobile-native-ui',
    path: 'apps/mobile/src/features/files/views/file-screen.tsx',
    valid:
      "import { Animated } from 'react-native'; export const view = <Animated.Text />;",
    invalid:
      "import { Animated as Motion } from 'react-native'; export const view = <Motion.Text />;",
    errors: 1,
    validPath: 'apps/mobile/src/components/ui/text.tsx',
  },
  {
    rule: 'web-views-no-promise-chains',
    path: 'apps/mobile/src/components/ui/use-highlighted-code.ts',
    valid:
      'export async function highlight(work) { try { return await work(); } catch { return undefined; } }',
    invalid: 'export const highlight = (work) => work().then(() => undefined);',
    errors: 1,
  },
  {
    rule: 'web-views-no-promise-chains',
    path: 'apps/mobile/src/components/ui/use-highlighted-code.ts',
    valid:
      'export async function highlight(work) { try { return await work(); } catch { return undefined; } }',
    invalid:
      'export const highlight = (work) => work().catch(() => undefined);',
    errors: 1,
  },
  {
    rule: 'web-views-no-promise-chains',
    path: 'apps/mobile/src/components/ui/use-highlighted-code.ts',
    valid:
      'export async function highlight(work) { try { return await work(); } catch { return undefined; } }',
    invalid:
      'export const highlight = (work) => work().finally(() => undefined);',
    errors: 1,
  },
  ...effectRuleCases,
  ...[
    'packages/client/src/rules/sample.spec.ts',
    'packages/client/spec/integration/sample.integration.ts',
    'packages/reviews/spec/contracts/sample.ts',
    'apps/server/spec/integration/sample.integration.ts',
    'apps/web/spec/integration/sample.test.tsx',
    'apps/web/spec/e2e/sample.e2e.ts',
    'apps/desktop/spec/e2e/sample.e2e.ts',
    'apps/web/spec/kit/sample.ts',
    'apps/mobile/spec/kit/sample.ts',
    'apps/server/spec/fakes/sample.ts',
    '.agents/skills/spec/integration/sample.integration.ts',
    'apps/web/src/features/files/views/sample.test.tsx',
    'apps/mobile/src/features/files/rules/sample.test.ts',
  ].flatMap((path) => [
    ...[
      ['Date.now();', 1],
      ['performance.now();', 1],
      ['new Date();', 1],
      ['Date(); Date(0);', 2],
      ["globalThis.Date(); window['Date'](); self.Date('fixed');", 3],
      [
        "globalThis['Date'].now(); window['performance'].now(); new self['Date']();",
        3,
      ],
      [
        "globalThis.Date['now'](); window.performance['now'](); new self.Date();",
        3,
      ],
      ['Date[method](); performance[method]();', 2],
    ].map(([invalid, errors]) => ({
      rule: 'spec-no-clock',
      path,
      valid:
        "expect(new Date('2026-01-01T00:00:00Z').toISOString()).toBe('2026-01-01T00:00:00.000Z'); TestClock.adjust(100); Date.parse('2026-01-01'); clock.now();",
      invalid,
      errors,
    })),
    ...[
      'apps/web/src/features/files/commands/sample.ts',
      'architecture/guardrail-tests.mjs',
      'apps/mobile/spec/kit/metro.ts',
      'apps/server/spec/fakes/scripted-service-update-runner.ts',
    ].map((validPath) => ({
      rule: 'spec-no-clock',
      path,
      validPath,
      valid: 'Date.now(); performance.now(); new Date();',
      invalid: 'Date.now();',
      errors: 1,
    })),
  ]),
  {
    rule: 'spec-no-skips',
    path: 'packages/client/src/sample.spec.ts',
    valid:
      "const test = { add: (...args) => args }; test.add('draft', false, 'run');",
    invalid: 'beforeAll(async () => {}, 30000);',
    errors: 1,
  },
  {
    rule: 'spec-no-skips',
    path: 'apps/web/spec/integration/sample.test.tsx',
    valid: "test.each([1])('keeps %s', async () => {});",
    invalid: "test.each([1])('keeps %s', async () => {}, 30000);",
    errors: 1,
  },
  {
    rule: 'spec-no-skips',
    path: 'packages/client/src/sample.spec.ts',
    valid:
      "async function runCase() {}; it('case', { concurrent: true }, runCase);",
    invalid:
      "async function runCase() {}; it('case', { timeout: 30000 }, runCase);",
    errors: 1,
  },
  {
    rule: 'spec-no-skips',
    path: 'packages/client/src/sample.spec.ts',
    valid:
      "const options = { concurrent: true }; async function runCase() {}; it('case', options, runCase);",
    invalid:
      "const options = { retry: 2 }; async function runCase() {}; it('case', options, runCase);",
    errors: 1,
  },
  {
    rule: 'spec-no-skips',
    path: 'apps/web/spec/integration/sample.test.tsx',
    valid: "test('case', async () => {});",
    invalid:
      "const deadline = { timeout: 30000 }; const options = { ...deadline }; test('case', options, async () => {});",
    errors: 1,
  },
  {
    rule: 'spec-no-skips',
    path: 'packages/client/src/sample.spec.ts',
    valid:
      "import { runCase } from './cases'; it('case', { concurrent: true }, runCase);",
    invalid:
      "import { limit } from './limits'; it('case', async () => {}, limit);",
    errors: 1,
  },
  ...[
    'packages/client/src/sample.spec.ts',
    '.agents/skills/spec/integration/sample.integration.ts',
    'apps/web/spec/integration/sample.test.tsx',
    'apps/desktop/spec/e2e/sample.e2e.ts',
  ].flatMap((path) => [
    {
      rule: 'spec-no-skips',
      path,
      valid: "test('keeps the result', async () => {});",
      invalid: "test('keeps the result', async () => {}, 30000);",
      errors: 1,
    },
    {
      rule: 'spec-no-skips',
      path,
      valid: "test('keeps the result', async () => {});",
      invalid: "test('keeps the result', { retry: 2 }, async () => {});",
      errors: 1,
    },
    {
      rule: 'spec-no-skips',
      path,
      valid: "test('keeps the result', async () => {});",
      invalid: "test('keeps the result', { timeout: 30000 }, async () => {});",
      errors: 1,
    },
  ]),
  ...[
    'apps/server/spec/integration/sample.integration.ts',
    'apps/desktop/spec/e2e/sample.e2e.ts',
  ].flatMap((path) => [
    ...[
      'skip',
      'only',
      'todo',
      'skipIf',
      'runIf',
      'fails',
      'fixme',
      'fail',
    ].map((modifier) => ({
      rule: 'spec-no-skips',
      path,
      valid:
        "test('keeps the result', async () => { await expect(page.getByRole('status')).toBeVisible(); });",
      invalid: `test['${modifier}']('keeps the result', () => {});`,
      errors: 1,
    })),
    {
      rule: 'spec-no-skips',
      path,
      valid:
        "test.skipIf(process.platform !== 'linux')('uses Linux sockets', () => {}); test['runIf']('darwin' === process.platform)('uses macOS', () => {});",
      invalid: "test.skipIf(disabled)('hides the case', () => {});",
      errors: 1,
    },
    {
      rule: 'spec-no-skips',
      path,
      valid: "test['each']([1])('keeps %s', () => {});",
      invalid: "test[modifier]('keeps the result', () => {});",
      errors: 1,
    },
    {
      rule: 'spec-no-skips',
      path,
      valid: "test('keeps the result', () => {});",
      invalid: "test.skip('first', () => {}); test.only('second', () => {});",
      errors: 2,
    },
    {
      rule: 'spec-no-skips',
      path,
      validPath: 'apps/desktop/spec/kit/sample.ts',
      valid: "test.skip('kit control', () => {});",
      invalid: "test.skip('keeps the result', () => {});",
      errors: 1,
    },
  ]),
  ...[
    'apps/web/spec/integration/sample.test.tsx',
    'apps/web/spec/e2e/sample.e2e.ts',
    'apps/desktop/spec/e2e/sample.e2e.ts',
  ].flatMap((path) => [
    ...[
      ['await new Promise(resolve => requestAnimationFrame(resolve));', 1],
      [
        "await new Promise(resolve => window['requestAnimationFrame'](resolve));",
        1,
      ],
      ['await new Promise(requestAnimationFrame);', 1],
      ['await new Promise(resolve => setTimeout(resolve, 10));', 1],
      ['await new Promise(resolve => setInterval(resolve, 10));', 1],
      ["await page['waitForTimeout'](10);", 1],
      ['await page[method](10);', 1],
      [
        "import { setTimeout as timer } from 'node:timers'; timer(done, 10).unref();",
        1,
      ],
      [
        "import * as timers from 'node:timers'; timers.setTimeout(done, 10).unref();",
        1,
      ],
      [
        "await new Promise(resolve => element['addEventListener']('transitionend', resolve));",
        1,
      ],
      [
        "await new Promise(resolve => element.addEventListener('animationend', resolve));",
        1,
      ],
      [
        "import { setTimeout as wait } from 'node:timers/promises'; await wait(10);",
        1,
      ],
      [
        "import * as timers from 'node:timers/promises'; await timers.setTimeout(10);",
        1,
      ],
      [
        "import { setTimeout } from 'node:timers/promises'; await setTimeout(10);",
        1,
      ],
      ["import { setInterval as ticks } from 'timers/promises'; ticks(10);", 1],
      [
        "await page.waitForTimeout(10); element.addEventListener('transitionend', done); element.addEventListener('animationend', done);",
        3,
      ],
    ].map(([invalid, errors]) => ({
      rule: 'web-journey-no-waits',
      path,
      valid:
        "await expect(page.getByRole('status')).toBeVisible(); await expect.element(status).toBeVisible(); await expect.poll(() => server.saved()).toBe('kept'); await connection.next(notice => notice.type === 'changed'); TestClock.adjust(100); element.addEventListener('saved', done);",
      invalid,
      errors,
    })),
    {
      rule: 'web-journey-no-waits',
      path,
      valid:
        "import { clearTimeout as clear } from 'node:timers'; clear(timer);",
      invalid:
        "import { setTimeout as pause } from 'node:timers/promises'; await pause(10);",
      errors: 1,
    },
    ...[
      'apps/web/spec/kit/sample.ts',
      'apps/desktop/spec/kit/sample.ts',
      'apps/mobile/spec/kit/sample.ts',
    ].map((validPath) => ({
      rule: 'web-journey-no-waits',
      path,
      validPath,
      valid:
        "import { setTimeout as wait } from 'node:timers/promises'; await wait(10);",
      invalid: 'await page.waitForTimeout(10);',
      errors: 1,
    })),
  ]),
  {
    rule: 'spec-no-clock',
    path: 'apps/server/src/rules/sample.spec.ts',
    valid: "expect(new Date('2026-01-01').getUTCFullYear()).toBe(2026);",
    invalid: "new Date(); performance['now'](); globalThis.Date['now']();",
    errors: 3,
  },
  {
    rule: 'spec-no-waits',
    path: 'apps/server/spec/kit/sample.ts',
    valid:
      'new Promise((resolve, reject) => setTimeout(() => reject(new Error("deadline")), 10));',
    invalid: 'await new Promise((r) => setTimeout(r, 10));',
    errors: 1,
  },
  {
    rule: 'spec-no-waits',
    path: 'apps/server/spec/kit/sample.ts',
    valid:
      'new Promise((resolve, reject) => setTimeout(() => reject(new Error("deadline")), 10)); new Promise(r => setTimeout(() => notify(), 10));',
    invalid:
      'new Promise((r) => setTimeout(() => r(undefined), 10)); new Promise((resolve) => setTimeout(() => { resolve(); }, 10)); new Promise((resolve) => setTimeout(function () { return resolve(); }, 10));',
    errors: 3,
  },
  ...[
    'packages/git/src/history/commands/sample.spec.ts',
    'apps/web/src/features/files/views/sample.test.tsx',
    'apps/desktop/spec/e2e/fixtures.ts',
    'apps/mobile/spec/kit/sample.ts',
    '.agents/skills/spec/integration/sample.integration.ts',
  ].map((path) => ({
    rule: 'spec-no-waits',
    path,
    valid: 'await expect.poll(() => existsSync(marker)).toBe(true);',
    invalid:
      "import { setTimeout as sleep } from 'node:timers/promises'; await new Promise((resolve) => setTimeout(resolve, 10)); await sleep(10); await Effect.runPromise(Effect.sleep('50 millis'));",
    errors: 3,
  })),
  ...[
    "import { TestClock } from 'effect/testing';",
    "import * as TestClock from 'effect/testing/TestClock';",
  ].map((clock) => ({
    rule: 'spec-no-waits',
    path: 'packages/client/src/features/projects/commands/sample.spec.ts',
    valid: `${clock} await Effect.runPromise(Effect.sleep('1 second').pipe(Effect.provide(TestClock.layer())));`,
    invalid: `${clock} const fiber = Effect.runFork(Effect.sleep('1 second'));`,
    errors: 1,
  })),
  ...[
    'it.effect',
    'it.effect.skip',
    'it.effect.only',
    'it.effect.each([1])',
    'check.effect',
  ].map((test) => ({
    rule: 'spec-no-waits',
    path: 'packages/client/src/rules/sample.spec.ts',
    valid: `import { it, it as check } from '@effect/vitest'; ${test}('virtual sleep', () => Effect.gen(function* () { yield* Effect.sleep(100); }));`,
    invalid: `import { it, it as check } from '@effect/vitest'; ${test}('virtual sleep', () => Effect.void); it.live('live sleep', () => Effect.sleep(100));`,
    errors: 1,
  })),
  ...[
    "import { TestClock } from 'effect/testing';",
    "import { TestClock as Clock } from 'effect/testing';",
    "import * as Clock from 'effect/testing/TestClock';",
  ].map((clock) => {
    const name =
      clock.includes('Clock as') || clock.includes('* as')
        ? 'Clock'
        : 'TestClock';
    return {
      rule: 'spec-no-waits',
      path: 'packages/client/src/rules/sample.spec.ts',
      valid: `${clock} Effect.provide(Effect.sleep(100), ${name}.layer());`,
      invalid: `${clock} import { it } from '@effect/vitest'; it.effect('live override', () => Effect.sleep(100).pipe(${name}.withLive)); it.effect('separate runtime', () => Effect.promise(() => Effect.runPromise(Effect.sleep(100))));`,
      errors: 2,
    };
  }),
  ...[
    'it.effect',
    'it.effect.skip',
    'it.effect.only',
    'it.effect.each([1])',
    'check.effect',
  ].map((test) => ({
    rule: 'spec-no-waits',
    path: 'packages/client/src/rules/sample.spec.ts',
    valid: `import { it, it as check } from '@effect/vitest'; const callback = () => Effect.sleep(100); ${test}('virtual', callback);`,
    invalid: `import { it, it as check } from '@effect/vitest'; const callback = () => Effect.sleep(100); ${test}('virtual', callback); it.live('live', callback);`,
    errors: 1,
  })),
  ...[
    'it.layer(Layer.empty)',
    'it.layer(Layer.empty, { excludeTestServices: false })',
    'check.layer(Layer.empty)',
    'tests.it.layer(Layer.empty)',
    'layer(Layer.empty)',
  ].flatMap((layer) =>
    ['', "'suite', "].map((name) => ({
      rule: 'spec-no-waits',
      path: 'packages/client/src/rules/sample.spec.ts',
      valid: `import { it, it as check, layer } from '@effect/vitest'; import * as tests from '@effect/vitest'; ${layer}(${name}(test) => { const callback = () => Effect.sleep(100); test.effect('virtual', callback); test.effect('inline', () => Effect.sleep(100)); });`,
      invalid: `import { it, it as check, layer } from '@effect/vitest'; import * as tests from '@effect/vitest'; ${layer}(${name}(test) => { test.effect('live runtime', () => Effect.promise(() => Effect.runPromise(Effect.sleep(100)))); });`,
      errors: 1,
    })),
  ),
  ...[
    [
      "import { it } from '@effect/vitest'; it.layer(Layer.empty)((outer) => { outer.layer(Layer.empty)('nested', (inner) => { inner.effect('virtual', () => Effect.sleep(100)); }); });",
      "import { it } from '@effect/vitest'; it.layer(Layer.empty, { excludeTestServices: true })((outer) => { outer.layer(Layer.empty)((inner) => { inner.effect('live', () => Effect.sleep(100)); }); });",
    ],
    [
      "import { it } from '@effect/vitest'; it.layer(Layer.empty)((test) => { test.effect('virtual', () => Effect.sleep(100)); });",
      "import { it } from '@effect/vitest'; it.layer(Layer.empty, { excludeTestServices: true })((test) => { test.effect('live', () => Effect.sleep(100)); });",
    ],
    [
      "import { it } from '@effect/vitest'; it.layer(Layer.empty)((test) => { test.effect('virtual', () => Effect.sleep(100)); });",
      "import { it } from '@effect/vitest'; it.layer(Layer.empty, options)((test) => { test.effect('unknown clock', () => Effect.sleep(100)); });",
    ],
    [
      "import { it } from '@effect/vitest'; it.layer(Layer.empty)((test) => { test.effect('virtual', () => Effect.sleep(100)); });",
      "import { it } from 'vite-plus/test'; it.layer(Layer.empty)((test) => { test.effect('unknown clock', () => Effect.sleep(100)); });",
    ],
    [
      "import { it } from '@effect/vitest'; const callback = () => Effect.sleep(100); const alias = callback; it.effect('virtual', alias);",
      "import { it } from '@effect/vitest'; const callback = () => Effect.sleep(100); it.effect('virtual', callback); Effect.runPromise(callback());",
    ],
    [
      "import { it } from '@effect/vitest'; const callback = function () { return Effect.sleep(100); }; it.effect('virtual', callback);",
      "import { it } from '@effect/vitest'; const callback = () => Effect.sleep(100); it.effect('not a callback', callback());",
    ],
    [
      "import { it } from '@effect/vitest'; function callback() { return Effect.sleep(100); } it.effect('virtual', callback);",
      "import { it } from '@effect/vitest'; function callback() { return Effect.sleep(100); } it.effect('virtual', callback); it.live('live', callback);",
    ],
    [
      "import { it } from '@effect/vitest'; it.effect('virtual', () => { function wait() { return Effect.sleep(100); } return wait(); });",
      "import { it } from '@effect/vitest'; it.effect('live runtime', () => { function wait() { return Effect.sleep(100); } return Effect.promise(() => Effect.runPromise(wait())); });",
    ],
    [
      "import { it } from '@effect/vitest'; import { TestClock } from 'effect/testing'; it.effect('virtual', () => Effect.promise(() => Effect.sleep(100).pipe(Effect.provide(TestClock.layer()), Effect.runPromise)));",
      "import { it } from '@effect/vitest'; it.effect('live runtime', () => Effect.promise(() => Effect.sleep(100).pipe(Effect.runPromise)));",
    ],
    [
      "import { it } from '@effect/vitest'; it.layer(Layer.empty)((test) => { test.effect('virtual', () => Effect.sleep(100)); });",
      "import { it } from '@effect/vitest'; import { TestClock } from 'effect/testing'; it.layer(Layer.empty)((test) => { test.effect('live override', () => Effect.sleep(100).pipe(TestClock.withLive)); });",
    ],
    [
      "import { it } from '@effect/vitest'; it.layer(Layer.empty)((test) => { test.effect('virtual', () => Effect.sleep(100)); });",
      "import { it } from '@effect/vitest'; it.layer(Layer.empty)((test) => { const other = (test) => test.effect('unknown clock', () => Effect.sleep(100)); other(api); });",
    ],
    [
      "import { it } from '@effect/vitest'; it.layer(Layer.empty)((test) => { test.effect('virtual', () => Effect.sleep(100)); });",
      "import { it } from '@effect/vitest'; it.layer(Layer.empty)((test) => { test = api; test.effect('unknown clock', () => Effect.sleep(100)); });",
    ],
    [
      "import { it } from '@effect/vitest'; const suite = (test) => { test.effect('virtual', () => Effect.sleep(100)); }; it.layer(Layer.empty)(suite); function named(test) { test.effect('virtual', () => Effect.sleep(100)); } it.layer(Layer.empty)(named);",
      "import { it } from '@effect/vitest'; const suite = (test) => { test.effect('unknown clock', () => Effect.sleep(100)); }; it.layer(Layer.empty)(suite); it.layer(Layer.empty, { excludeTestServices: true })(suite);",
    ],
    [
      "import { it } from '@effect/vitest'; const suite = (test) => { test.effect('virtual', () => Effect.sleep(100)); }; it.layer(Layer.empty)(suite);",
      "import { it } from '@effect/vitest'; const suite = (test) => { test.effect('unknown clock', () => Effect.sleep(100)); }; it.layer(Layer.empty)(suite); suite(api);",
    ],
  ].map(([valid, invalid]) => ({
    rule: 'spec-no-waits',
    path: 'packages/client/src/rules/sample.spec.ts',
    valid,
    invalid,
    errors: 1,
  })),
  {
    rule: 'spec-no-waits',
    path: 'packages/client/src/rules/sample.spec.ts',
    valid:
      "import { it } from '@effect/vitest'; it.effect('virtual', () => Effect.sleep(100));",
    invalid:
      "import { it } from 'vite-plus/test'; it.effect('not an Effect test', () => Effect.sleep(100));",
    errors: 1,
  },
  ...[
    [
      "import { Effect, Layer, ManagedRuntime } from 'effect'; import { it } from '@effect/vitest'; import { TestClock } from 'effect/testing'; const runtime = ManagedRuntime.make(Layer.empty); it.effect('virtual', () => Effect.promise(() => runtime.runPromise(Effect.sleep(100).pipe(Effect.provide(TestClock.layer())))));",
      "import { Effect, Layer, ManagedRuntime } from 'effect'; import { it } from '@effect/vitest'; const runtime = ManagedRuntime.make(Layer.empty); it.effect('live runtime', () => Effect.promise(() => runtime.runPromise(Effect.sleep(100))));",
      1,
    ],
    [
      "import { Effect } from 'effect'; import { TestClock } from 'effect/testing'; const program = Effect.sleep(100); Effect.runPromise(program.pipe(Effect.provide(TestClock.layer())));",
      "import { Effect } from 'effect'; import { TestClock } from 'effect/testing'; const program = Effect.sleep(100); Effect.runPromise(program.pipe(Effect.provide(TestClock.layer()))); Effect.runPromise(program);",
      1,
    ],
    [
      "import * as Effect from 'effect/Effect'; import { TestClock } from 'effect/testing'; Effect.runPromise(Effect.sleep(100).pipe(Effect.provide(TestClock.layer())));",
      "import * as Effect from 'effect/Effect'; import { TestClock } from 'effect/testing'; Effect.runPromise(Effect.sleep(100));",
      1,
    ],
    [
      "import * as tests from '@effect/vitest'; tests.it.effect('virtual', () => Effect.sleep(100));",
      "import * as tests from 'vite-plus/test'; tests.it.effect('live', () => Effect.sleep(100));",
      1,
    ],
    [
      "import { TestClock } from 'effect/testing'; Effect.sleep(100).pipe(Effect.provide(TestClock.layer()), TestClock.withLive);",
      "import { TestClock } from 'effect/testing'; Effect.sleep(100).pipe(TestClock.withLive, Effect.provide(TestClock.layer()));",
      1,
    ],
  ].map(([valid, invalid, errors]) => ({
    rule: 'spec-no-waits',
    path: 'packages/client/src/rules/sample.spec.ts',
    valid,
    invalid,
    errors,
  })),
  ...[
    [
      "vi.useRealTimers(); it('virtual', () => Date.now()); vi.useFakeTimers();",
      "vi.useFakeTimers(); it('live', () => Date.now()); vi.useRealTimers();",
      1,
    ],
    [
      "describe('virtual', () => { vi.useFakeTimers(); it('virtual', () => Date.now()); });",
      "describe('live', () => { vi.useFakeTimers(); it('live', () => Date.now()); }); vi.useRealTimers();",
      1,
    ],
    [
      "it('virtual', () => { vi.useFakeTimers(); Date.now(); new Date(); Date(); vi.useRealTimers(); });",
      "it('live', () => { Date.now(); vi.useFakeTimers(); });",
      1,
    ],
    [
      "it('virtual', () => { vi.useFakeTimers(); Date.now(); }); it('other', () => new Date(0));",
      "it('virtual', () => { vi.useFakeTimers(); }); it('other', () => Date.now());",
      1,
    ],
    [
      "it('virtual', () => { vi.useFakeTimers(); Date.now(); vi.useRealTimers(); });",
      "it('restored', () => { vi.useFakeTimers(); vi.useRealTimers(); Date.now(); });",
      1,
    ],
    [
      "describe('virtual', () => { beforeEach(() => vi.useFakeTimers()); afterEach(() => vi.useRealTimers()); it('clock', () => Date.now()); });",
      "describe('virtual', () => { beforeEach(() => vi.useFakeTimers()); it('clock', () => Date.now()); }); describe('live', () => { it('clock', () => Date.now()); });",
      1,
    ],
    [
      "describe('virtual', () => { it('clock', () => Date.now()); beforeAll(() => vi.useFakeTimers()); afterAll(() => vi.useRealTimers()); });",
      "describe('virtual', () => { beforeEach(() => vi.useFakeTimers()); describe('live', () => { beforeEach(() => vi.useRealTimers()); it('clock', () => Date.now()); }); });",
      1,
    ],
    [
      "it('virtual', () => { vi.useFakeTimers({ toFake: ['Date'] }); Date.now(); });",
      "it('live Date', () => { vi.useFakeTimers({ toFake: ['setTimeout'] }); Date.now(); });",
      1,
    ],
    [
      "import { vi as timers } from 'vite-plus/test'; it('virtual', () => { timers.useFakeTimers(); Date.now(); });",
      'function unrelated(vi) { vi.useFakeTimers(); Date.now(); }',
      1,
    ],
    [
      "import { vitest } from 'vite-plus/test'; it('virtual', () => { vitest.useFakeTimers({ toFake: ['performance'] }); performance.now(); });",
      "it('live performance', () => { vi.useFakeTimers({ toFake: ['Date'] }); performance.now(); });",
      1,
    ],
    [
      "it('virtual', () => { vi.useFakeTimers({ toNotFake: ['performance'] }); Date.now(); });",
      "it('live Date', () => { vi.useFakeTimers({ toNotFake: ['Date'] }); Date.now(); });",
      1,
    ],
    [
      "it('virtual', () => { vi.useFakeTimers({ ['toFake']: ['Date'] }); Date.now(); });",
      "it('live Date', () => { vi.useFakeTimers({ ['toFake']: ['setTimeout'] }); Date.now(); });",
      1,
    ],
    [
      "it('virtual', () => { vi.useFakeTimers({ toFake: ['setTimeout'] }); vi.useFakeTimers({ toFake: ['Date'] }); Date.now(); });",
      "it('live Date', () => { vi.useFakeTimers({ toFake: ['Date'] }); vi.useFakeTimers({ toFake: ['setTimeout'] }); Date.now(); });",
      1,
    ],
    [
      "it('virtual', () => { vi.useFakeTimers(); Date.now(); });",
      "it('restored', () => { vi.useFakeTimers(); try { work(); } finally { vi.useRealTimers(); } Date.now(); });",
      1,
    ],
    [
      "it('virtual', () => { vi.useFakeTimers(); Date.now(); });",
      "it('possibly live', () => { vi.useFakeTimers(); if (condition) vi.useRealTimers(); Date.now(); });",
      1,
    ],
    [
      "it('virtual', () => { { vi.useFakeTimers(); Date.now(); } });",
      "it('live', () => { vi.useFakeTimers(); { vi.useRealTimers(); Date.now(); } });",
      1,
    ],
    [
      "it('virtual', () => { vi.useFakeTimers({ now: 0 }); Date.now(); });",
      "it('unknown clock', () => { vi.useFakeTimers({ ...options }); Date.now(); });",
      1,
    ],
    [
      "import {it,vi} from 'vite-plus/test'; it('virtual',()=>{vi.useFakeTimers();Date.now();vi.useRealTimers();});",
      "import {it,vi} from 'vite-plus/test'; it('virtual',()=>{vi.useFakeTimers();Date.now();vi.useRealTimers();});it('live',()=>Date.now());",
      1,
    ],
    [
      "import * as V from 'vite-plus/test'; V.it('virtual',()=>{V.vi.useFakeTimers();Date.now();});",
      "import * as V from 'vite-plus/test'; V.it('live',()=>{V.vi.useFakeTimers();V.vi.useRealTimers();Date.now();});",
      1,
    ],
    [
      "it('virtual', () => { vi.useFakeTimers({ toFake: [] }); Date.now(); });",
      "it('live', () => { vi.useFakeTimers({ toNotFake: ['Date'] }); Date.now(); });",
      1,
    ],
    [
      "beforeAll(() => vi.useFakeTimers());afterEach(() => vi.useRealTimers());it('first', () => Date.now());",
      "beforeAll(() => vi.useFakeTimers());afterEach(() => vi.useRealTimers());it('first', () => {});it('second', () => Date.now());",
      1,
    ],
    [
      "beforeAll(() => vi.useFakeTimers());beforeEach(() => vi.useFakeTimers());afterEach(() => vi.useRealTimers());it('first', () => {});it('second', () => Date.now());",
      "beforeAll(() => vi.useFakeTimers());it('first', () => vi.useRealTimers());it('second', () => Date.now());",
      1,
    ],
    [
      "afterEach(() => vi.useRealTimers());it('outside', () => {});describe('inner', () => {beforeAll(() => vi.useFakeTimers());it('first', () => Date.now());});",
      "beforeAll(() => vi.useFakeTimers());describe('previous', () => {afterAll(() => vi.useRealTimers());it('first', () => {});});it('second', () => Date.now());",
      1,
    ],
    [
      "it('virtual', () => { vi.useFakeTimers({ toNotFake: ['performance'] }); Date.now(); });",
      "it('unknown clock', () => { vi.useFakeTimers({ toNotFake: [excluded] }); Date.now(); });",
      1,
    ],
    [
      "const body = () => Date.now(); beforeEach(() => vi.useFakeTimers({ now: 0 })); afterEach(() => vi.useRealTimers()); it('virtual', body);",
      "const body = () => Date.now(); describe('virtual', () => { beforeEach(() => vi.useFakeTimers()); it('virtual', body); }); it('live', body);",
      1,
    ],
    [
      "function body() { return Date.now(); } describe('virtual', () => { beforeEach(() => vi.useFakeTimers()); it('virtual', body); });",
      "const body = () => Date.now(); beforeEach(() => vi.useFakeTimers()); it('virtual', body); body();",
      1,
    ],
    [
      "const suite = () => { it('virtual', () => Date.now()); }; describe('virtual', () => { beforeEach(() => vi.useFakeTimers()); describe('inner', suite); });",
      "const suite = () => { it('clock', () => Date.now()); }; describe('virtual', () => { beforeEach(() => vi.useFakeTimers()); describe('inner', suite); }); describe('live', suite);",
      1,
    ],
    [
      "beforeAll(() => vi.useFakeTimers()); afterEach(() => vi.useFakeTimers()); afterEach(() => vi.useRealTimers()); it('first', () => {}); it('virtual', () => Date.now());",
      "beforeAll(() => vi.useFakeTimers()); afterEach(() => vi.useRealTimers()); afterEach(() => vi.useFakeTimers()); it('first', () => {}); it('live', () => Date.now());",
      1,
    ],
    [
      "beforeAll(() => vi.useFakeTimers()); beforeEach(() => vi.useFakeTimers()); afterEach(vi.useRealTimers); it('first', () => {}); it('virtual', () => Date.now());",
      "beforeAll(() => vi.useFakeTimers()); afterEach(vi.useRealTimers); it('first', () => {}); it('live', () => Date.now());",
      1,
    ],
    [
      "it('virtual', () => { vi.useFakeTimers(); const now = () => Date.now(); now(); vi.useRealTimers(); });",
      "it('live', () => { vi.useFakeTimers(); const now = () => Date.now(); vi.useRealTimers(); now(); });",
      1,
    ],
    [
      "vi.useRealTimers(); it('virtual', () => Date.now()); describe('later collector', () => { vi.useFakeTimers(); });",
      "vi.useFakeTimers(); it('live', () => Date.now()); describe('later collector', () => { vi.useRealTimers(); });",
      1,
    ],
    [
      "beforeEach(() => vi.useFakeTimers()); const restore = () => vi.useRealTimers(); const read = () => Date.now(); it('first', restore); it('virtual', read);",
      "beforeAll(() => vi.useFakeTimers()); const restore = () => vi.useRealTimers(); const read = () => Date.now(); it('first', restore); it('live', read);",
      1,
    ],
    [
      "beforeEach(() => vi.useFakeTimers()); function first() { it('restore', () => vi.useRealTimers()); } describe('first', first); it('virtual', () => Date.now());",
      "beforeAll(() => vi.useFakeTimers()); function first() { it('restore', () => vi.useRealTimers()); } describe('first', first); it('live', () => Date.now());",
      1,
    ],
    [
      "beforeEach(() => vi.useFakeTimers()); function restore() { vi.useRealTimers(); } const read = () => Date.now(); it('first', () => restore()); it('virtual', read);",
      "beforeAll(() => vi.useFakeTimers()); function restore() { vi.useRealTimers(); } const read = () => Date.now(); it('first', () => restore()); it('live', read);",
      1,
    ],
  ].map(([valid, invalid, errors]) => ({
    rule: 'spec-no-clock',
    path: 'packages/client/src/rules/sample.spec.ts',
    valid,
    invalid,
    errors,
  })),
  ...[
    'apps/web/src/features/files/commands/sample.ts',
    'apps/mobile/spec/kit/simulator.ts',
    'apps/server/spec/fakes/scripted-service-update-runner.ts',
    'apps/web/spec/integration/sample.test.tsx',
  ].map((validPath) => ({
    rule: 'spec-no-waits',
    path: 'apps/server/spec/fakes/sample.ts',
    validPath,
    valid:
      "import { setTimeout as sleep } from 'node:timers/promises'; await sleep(10); await Effect.runPromise(Effect.sleep('50 millis'));",
    invalid: "await Effect.runPromise(Effect.sleep('50 millis'));",
    errors: 1,
  })),
  {
    rule: 'spec-no-mocking',
    path: 'packages/client/src/rules/sample.spec.ts',
    valid:
      'Reflect.defineProperty(local, "value", { value: 1 }); Object.assign(local, { value: 1 }); Object.assign({}, window);',
    invalid:
      'Reflect.defineProperty(console, "warn", { value: () => {} }); Reflect["defineProperty"](globalThis, "fetch", { value: () => {} }); Object.assign(window, { fetch: () => {} }); Object["assign"](console, { warn: () => {} });',
    errors: 4,
  },
  ...[
    'apps/server/src/git/fixture.spec.ts',
    'apps/web/spec/integration/probe.test.tsx',
  ].map((path) => ({
    rule: 'no-direct-vitest-imports',
    path,
    valid:
      "import { expect } from 'vite-plus/test'; expect(read()).toBe('ready');",
    invalid: "import { vi as mocking } from 'vitest'; mocking.fn();",
    errors: 1,
  })),
  {
    rule: 'no-direct-vitest-imports',
    path: 'apps/server/src/git/fixture.spec.ts',
    valid:
      "import { expect, it } from 'vite-plus/test'; it('reads the data', () => expect(read()).toBe('ready'));",
    invalid:
      "import { expect, it } from 'vitest'; if (enabled) { it('reads the data', () => expect(read()).toBe('ready')); }",
    errors: 1,
  },
  {
    rule: 'spec-asserts',
    path: 'apps/server/src/git/fixture.spec.ts',
    valid:
      "import { expect, it } from 'vite-plus/test'; it('reads the data', () => expect(read()).toBe('ready'));",
    invalid:
      "import { expect, it } from 'vite-plus/test'; if (enabled) { it('reads the data', () => expect(read()).toBe('ready')); }",
    errors: 1,
  },
  {
    rule: 'no-direct-vitest-imports',
    path: 'apps/server/spec/kit/clock.ts',
    valid:
      "import { vi as timers } from 'vite-plus/test'; timers.useFakeTimers(); Date.now(); timers.useRealTimers();",
    invalid:
      "import { vi as timers } from 'vitest'; timers.useFakeTimers(); Date.now(); timers.useRealTimers();",
    errors: 1,
  },
  {
    rule: 'spec-no-clock',
    path: 'apps/server/spec/kit/clock.ts',
    valid:
      "import { vi as timers } from 'vite-plus/test'; timers.useFakeTimers(); Date.now(); timers.useRealTimers();",
    invalid:
      "import { vi as timers } from 'vite-plus/test'; timers.useFakeTimers(); timers.useRealTimers(); Date.now();",
    errors: 1,
  },
  {
    rule: 'no-direct-vitest-imports',
    path: 'apps/web/src/features/files/test-api.ts',
    valid: "export { commands } from 'vite-plus/test/browser';",
    invalid: "export { commands } from 'vitest/browser';",
    errors: 1,
  },
  {
    rule: 'no-direct-vitest-imports',
    path: 'apps/web/src/features/files/test-api.ts',
    valid: "const runner = await import('vite-plus/test');",
    invalid: 'const runner = await import(`vitest`);',
    errors: 1,
  },
  {
    rule: 'no-direct-vitest-imports',
    path: 'apps/server/spec/kit/setup.ts',
    valid:
      "declare module 'vitest' { interface ProvidedContext { serverBuild: string; } }",
    invalid:
      "type Context = import('vitest').ProvidedContext; import legacy = require('vitest'); const runner = require('vitest');",
    errors: 3,
  },
  {
    rule: 'spec-no-mocking',
    path: 'apps/web/spec/integration/sample.test.tsx',
    valid:
      'Reflect.defineProperty(local, "value", { value: 1 }); Object.assign(local, { value: 1 }); Object.assign({}, window);',
    invalid:
      'Reflect.defineProperty(console, "warn", { value: () => {} }); Reflect["defineProperty"](globalThis, "fetch", { value: () => {} }); Object.assign(window, { fetch: () => {} }); Object["assign"](console, { warn: () => {} });',
    errors: 4,
  },
  {
    rule: 'spec-no-mocking',
    path: 'apps/mobile/spec/screens/sample.spec.tsx',
    valid:
      "import { expect, it } from 'vite-plus/test'; it('copies the path', async () => { await copy.click(); await expect.poll(clipboardText).toBe('/demo'); });",
    invalid:
      "import { expect, it, vi } from 'vite-plus/test'; it('copies the path', () => { const spy = vi.spyOn(Linking, 'openURL'); expect(spy).toHaveBeenCalled(); });",
    errors: 3,
  },
  {
    rule: 'spec-no-mocking',
    path: 'packages/client/src/rules/sample.spec.ts',
    valid: 'Object.defineProperty(local, "value", { value: 1 });',
    invalid:
      'Object.defineProperty(console, "warn", { value: () => {} }); Object.defineProperty(globalThis, "fetch", { value: () => {} }); Object.defineProperty(window, "fetch", { value: () => {} });',
    errors: 3,
  },
  {
    rule: 'spec-no-mocking',
    path: 'apps/web/spec/integration/sample.test.tsx',
    valid: 'Object.defineProperty(local, "value", { value: 1 });',
    invalid: 'Object.defineProperty(window, "fetch", { value: () => {} });',
    errors: 1,
  },
  {
    rule: 'spec-no-clock',
    path: 'packages/client/src/features/files/rules/sample.spec.ts',
    valid: 'expect(parse(input)).toEqual([]);',
    invalid:
      'const start = performance.now(); expect(Date.now()).toBeLessThan(1000);',
    errors: 2,
  },
  {
    rule: 'spec-no-waits',
    path: 'apps/server/spec/integration/sample.integration.ts',
    valid: 'await connection.next(notice => notice.type === "subscribed");',
    invalid: 'await delay(600);',
    errors: 1,
  },
  {
    rule: 'spec-no-waits',
    path: 'apps/server/src/adapters/sample.spec.ts',
    valid: 'await expect.poll(() => pipeHasReader(head)).toBe(true);',
    invalid: 'await Effect.sleep(300);',
    errors: 1,
  },
  {
    rule: 'spec-no-waits',
    path: 'apps/server/spec/kit/sample.ts',
    valid: 'await once(child, "exit");',
    invalid:
      'import { setTimeout as pause } from "node:timers/promises"; await pause(100);',
    errors: 1,
  },
  {
    rule: 'spec-no-mocking',
    path: 'packages/client/src/features/files/rules/sample.spec.ts',
    valid: 'console.warn("observed");',
    invalid: 'console.warn = () => {}; window.fetch = () => {};',
    errors: 2,
  },
  {
    rule: 'spec-no-mocking',
    path: 'apps/web/spec/integration/sample.test.tsx',
    valid: 'console.warn("observed");',
    invalid: 'console.warn = () => {}; window.fetch = () => {};',
    errors: 2,
  },
  {
    rule: 'web-api-owns-request',
    path: 'apps/web/src/features/reviews/live.ts',
    valid: "import { RequestError } from '@porcelain/client/transport';",
    invalid: "import { HttpApiClient } from 'effect/http-api';",
    errors: 1,
  },

  {
    rule: 'client-owns-shared-logic',
    path: 'apps/web/src/shared/query/file-drafts.ts',
    valid: "import { retainedFileDrafts } from '@porcelain/client/files';",
    invalid: "export { retainedFileDrafts } from '@porcelain/client/files';",
    errors: 1,
  },
  {
    rule: 'client-owns-shared-logic',
    path: 'apps/web/src/features/files/index.ts',
    valid: "export { FileEditor } from './views/file-editor';",
    invalid: "export type { FileDraftState } from '@porcelain/client/files';",
    errors: 1,
  },
  {
    rule: 'client-owns-shared-logic',
    path: 'apps/mobile/src/features/files/api.ts',
    valid: "import { filesApi } from '@porcelain/client/files/api';",
    invalid: "export * from '@porcelain/client/files/api';",
    errors: 1,
  },
  {
    rule: 'client-owns-shared-logic',
    path: 'apps/mobile/src/features/projects/queries/inventory.ts',
    valid: 'const options = { queryKey: queryKeys.inventory(environmentId) };',
    invalid:
      "const key = ['inventory', environmentId]; const options = { queryKey: key };",
    errors: 1,
  },
  {
    rule: 'client-owns-shared-logic',
    path: 'packages/client/src/features/reviews/queries/comments.ts',
    valid:
      "const options = { queryKey: queryKeys.worktreeSurface(connection, scope, ['comments']) };",
    invalid:
      "const options = { queryKey: ['review', connection.environmentId, scope.worktreeId, 'comments'] };",
    errors: 1,
  },
  {
    rule: 'client-owns-shared-logic',
    path: 'packages/client/src/features/projects/store.ts',
    valid:
      'const queue = createWriteQueue(); const submit = () => queue.enqueue(write);',
    invalid:
      'let tail = Promise.resolve(); const submit = () => tail.then(write);',
    errors: 1,
  },
  {
    rule: 'client-owns-shared-logic',
    path: 'apps/web/src/features/files/queries/text.ts',
    valid: 'function read(connection) { return connection.transport; }',
    invalid:
      "function read(connection) { if (!connection) throw new Error('A connection is required'); }",
    errors: 1,
  },
  {
    rule: 'client-owns-shared-logic',
    path: 'packages/client/src/features/files/queries/text.ts',
    valid:
      'assertCurrentAnswer(signal, result.worktreeId === scope.worktreeId);',
    invalid:
      "signal.throwIfAborted(); if (result.worktreeId !== scope.worktreeId) throw new Error('Wrong worktree');",
    errors: 1,
  },
  {
    rule: 'client-owns-shared-logic',
    path: 'packages/client/src/features/reviews/commands/comments.ts',
    valid:
      'assertCurrentAnswer(signal, threads.every(thread => thread.worktreeId === worktreeId));',
    invalid:
      "throw new Error('The comment context changed. Reopen Porcelain to continue safely.');",
    errors: 1,
  },
  {
    rule: 'interfaces-only-in-ports',
    path: 'packages/files/src/models/list-directory.ts',
    valid: `export type ListDirectoryInput = { worktreeId: string; path: string };`,
    invalid: `export interface ListDirectoryInput {
  worktreeId: string;
  path: string;
}`,
    errors: 1,
  },
  {
    rule: 'interfaces-only-in-ports',
    path: 'packages/files/src/services/list-directory-service.ts',
    valid:
      "import type { ListDirectoryOptions } from '../models/list-directory.ts'; export type ListingOptions = ListDirectoryOptions;",
    invalid:
      'export interface ListDirectoryOptions { maxEntries: number; maxResponseBytes: number; }',
    errors: 1,
  },
  {
    rule: 'interfaces-only-in-ports',
    path: 'apps/server/src/runtime/lane-observer.ts',
    valid: `import type { LaneObserver } from '../ports/lane-observer.ts'; export type LaneObserverOptions = { observer: LaneObserver };`,
    invalid: `export interface LaneObserver {
  queued(lane: string): void;
  settled(lane: string, failed: boolean): void;
}
`,
    errors: 1,
  },
  {
    rule: 'interfaces-only-in-ports',
    path: 'packages/files/src/services/list-directory-service.ts',
    valid: `declare global { type ListingBudget = { entries: number }; } export {};`,
    invalid: `
declare global {
  interface ListingBudget {
    entries: number;
  }
}
`,
    errors: 1,
  },

  {
    rule: 'naming',
    path: 'packages/access/src/rules/credential.ts',
    valid: `const ID_PATTERN =
  '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';`,
    invalid: `const idPattern =
  '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';`,
    errors: 1,
  },
  {
    rule: 'naming',
    path: 'packages/reviews/spec/fakes/in-memory-comment-seen-store.ts',
    valid: `export class InMemoryCommentSeenStore implements CommentSeenStore {
}`,
    invalid: `export class MemoryCommentSeenStore implements CommentSeenStore {
}`,
    errors: 1,
  },

  {
    rule: 'interfaces-only-in-ports',
    path: 'apps/server/src/runtime/delay.ts',
    valid: `import type { ProbeDelay } from '../ports/probe-delay.ts'; export type DelayOptions = { delay: ProbeDelay };`,
    invalid: `
export interface ProbeDelay {
  readonly milliseconds: string;
}
`,
    errors: 1,
  },
  {
    rule: 'interfaces-only-in-ports',
    path: 'apps/server/src/runtime/probe-handle.ts',
    valid: `import type { ProbeHandle } from '../ports/probe-handle.ts'; export type ProbeHandleResult = ProbeHandle;`,
    invalid: `export type ProbeHandle = { close(): Promise<void> };
`,
    errors: 1,
  },
  {
    rule: 'interfaces-only-in-ports',
    path: 'packages/git/src/shared/dtos/probe-handle.ts',
    valid: `import type { ProbeHandle } from '../interfaces/probe-handle.ts'; export type ProbeHandleResult = ProbeHandle;`,
    invalid: `export type ProbeHandle = { close(): Promise<void> };
`,
    errors: 1,
  },
  {
    rule: 'naming',
    path: 'apps/server/src/adapters/runtime/probe-reader.ts',
    valid: `export class ProbeReader {}`,
    invalid: `export class probeReader {}`,
    errors: 1,
  },

  {
    rule: 'no-comments',
    path: 'packages/files/src/services/list-directory-service.ts',
    valid:
      "import { Effect } from 'effect'; export const execute = Effect.fn('ListDirectoryService.execute')(function* () { return limit; });",
    invalid:
      "/** oxlint-disable */\nimport { Effect } from 'effect'; export const execute = Effect.fn('ListDirectoryService.execute')(function* () { return limit; });",
    errors: 1,
  },
  {
    rule: 'no-comments',
    path: 'packages/files/src/services/list-directory-service.ts',
    valid: 'export const options = { limit: entries + 1 };',
    invalid:
      'export const options = { /** eslint-disable-next-line */ limit: entries + 1 };',
    errors: 1,
  },
  {
    rule: 'no-comments',
    path: 'architecture/oxlint-plugin.mjs',
    valid: `const domainPackage = '(?:projects|changes|reviews|files|git-actions|access)';
`,
    invalid: `// the six domain packages
const domainPackage = '(?:projects|changes|reviews|files|git-actions|access)';
`,
    errors: 1,
  },
  {
    rule: 'no-comments',
    path: 'vitest.config.ts',
    valid: `export default defineConfig({
});`,
    invalid: `// one project per package
export default defineConfig({
});`,
    errors: 1,
  },
  {
    rule: 'no-comments',
    path: 'packages/projects/src/rules/probe-loose.ts',
    valid:
      'export function probeLoose(left: string, right: string): boolean { return left === right; }',
    invalid: `// compares loosely
export function probeLoose(left: string, right: string): boolean {
  return left == right;
}
`,
    errors: 1,
  },

  {
    rule: 'root-scripts-import-no-package',
    path: 'scripts/feature-api-routes.ts',
    valid: "import * as files from '@porcelain/contracts/files';",
    invalid: "import { filesApi } from '@porcelain/client/files/api';",
    errors: 1,
  },

  {
    rule: 'spec-asserts',
    path: 'apps/server/src/http/status-policy.spec.ts',
    valid:
      "it('reads the observed server health', () => { expect(readHealth().status).toBe('ok'); });",
    invalid:
      "it('reads the observed server health', () => { expect(true).toBe(true); });",
    errors: 2,
  },

  {
    rule: 'client-platform-through-ports',
    path: 'packages/client/src/features/access/store.ts',
    valid: "import { AtomRef } from 'effect/reactivity';",
    invalid: "import { useAtomRef } from '@effect/atom-react';",
    errors: 1,
  },

  {
    rule: 'client-platform-through-ports',
    path: 'packages/client/src/features/access/queries/environments.ts',
    valid: "import type { QueryFunctionContext } from '@tanstack/query-core';",
    invalid: "import { useQuery } from '@tanstack/react-query';",
    errors: 1,
  },
  {
    rule: 'web-transport-owner',
    path: 'apps/mobile/src/shared/api/transport.ts',
    valid: 'export const send = (address: URL) => fetch(address);',
    invalid:
      'export const listen = (address: string) => new WebSocket(address);',
    errors: 1,
  },
  {
    rule: 'web-transport-owner',
    path: 'apps/mobile/src/features/access/views/settings-screen.tsx',
    valid: 'export const Settings = () => <Text>Environments</Text>;',
    invalid:
      'export const read = () => fetch("http://localhost/api/environment");',
    errors: 1,
  },
  {
    rule: 'client-platform-through-ports',
    path: 'packages/client/src/features/access/api.ts',
    valid:
      'export const name = (platform: { name(): string }) => platform.name();',
    invalid: 'export const name = navigator.userAgent;',
    errors: 1,
  },

  {
    rule: 'web-api-owns-request',
    path: 'packages/client/src/features/access/commands/pairing.ts',
    valid: "import { ConnectionError } from '@porcelain/client/transport';",
    invalid: "import { HttpApiClient } from 'effect/http-api';",
    errors: 1,
  },
  {
    rule: 'mobile-native-ui',
    path: 'apps/mobile/src/features/projects/views/project-actions.tsx',
    valid:
      "import { Sheet } from '../../../components/ui/sheet'; export const Rename = () => <Sheet title='Rename project' />;",
    invalid:
      "import { BottomSheet as Panel } from '@expo/ui'; export const Rename = () => <Panel isPresented />;",
    errors: 1,
  },
  {
    rule: 'mobile-native-ui',
    path: 'apps/mobile/src/components/ui/sheet.android.tsx',
    valid:
      "import { Host } from '@expo/ui/jetpack-compose'; export const Frame = () => <Host />;",
    invalid:
      "import { ModalBottomSheet } from '@expo/ui/jetpack-compose'; export const Frame = () => <ModalBottomSheet />;",
    errors: 1,
  },
  {
    rule: 'mobile-native-ui',
    path: 'apps/mobile/src/features/files/views/file-action-sheet.tsx',
    valid:
      "import { Sheet } from '../../../components/ui/sheet'; export const Form = () => <Sheet title='New file' />;",
    invalid:
      "import Sheet from '@expo/ui/community/bottom-sheet'; export const Form = () => <Sheet />;",
    errors: 1,
  },
  {
    rule: 'mobile-native-ui',
    path: 'apps/mobile/src/features/files/views/file-action-sheet.tsx',
    valid:
      "import * as UI from '@expo/ui'; export const Form = () => <UI.Host />;",
    invalid:
      "import * as UI from '@expo/ui'; export const Form = () => <UI.BottomSheet isPresented />;",
    errors: 1,
  },
  {
    rule: 'mobile-native-ui',
    validPath: 'apps/mobile/src/components/ui/item-menu.android.tsx',
    path: 'apps/mobile/src/features/access/views/pair-computer-sheet.tsx',
    valid:
      "import { RNHostView } from '@expo/ui'; export const Row = () => <RNHostView matchContents />;",
    invalid:
      "import { RNHostView } from '@expo/ui'; export const Row = () => <RNHostView matchContents />;",
    errors: 1,
  },
  {
    rule: 'mobile-native-ui',
    validPath: 'apps/mobile/src/shell/app-tabs.tsx',
    path: 'apps/mobile/src/shell/tab-stack.tsx',
    valid:
      "import { NativeTabs } from 'expo-router/native-tabs'; export const Tabs = () => <NativeTabs />;",
    invalid:
      "import { NativeTabs } from 'expo-router/native-tabs'; export const Tabs = () => <NativeTabs />;",
    errors: 1,
  },
  {
    rule: 'mobile-native-ui',
    validPath: 'apps/mobile/src/components/ui/code-view.ios.tsx',
    path: 'apps/mobile/src/features/files/views/files-screen.tsx',
    valid:
      "import { requireNativeView } from 'expo'; export const Renderer = requireNativeView('PorcelainRenderer');",
    invalid:
      "import { requireNativeView as bind } from 'expo'; export const Renderer = bind('PorcelainRenderer');",
    errors: 1,
  },
  {
    rule: 'mobile-native-ui',
    validPath: 'apps/mobile/src/components/ui/code-view.ios.tsx',
    path: 'apps/mobile/src/features/files/views/files-screen.tsx',
    valid: "import * as Expo from 'expo';",
    invalid: "import * as Expo from 'expo';",
    errors: 1,
  },
  {
    rule: 'mobile-native-ui',
    path: 'apps/mobile/src/features/reviews/views/review-screen.tsx',
    valid: "import type { NativeTabsProps } from 'expo-router/native-tabs';",
    invalid:
      "import { NativeTabs as Tabs } from 'expo-router/native-tabs'; export const Detail = () => <Tabs />;",
    errors: 1,
  },
  {
    rule: 'mobile-native-ui',
    path: 'apps/mobile/src/shell/app-tabs.tsx',
    valid:
      "import { NativeTabs } from 'expo-router/native-tabs'; export const Phone = () => <NativeTabs />;",
    invalid: "export { Platform } from 'react-native';",
    errors: 1,
  },
  {
    rule: 'mobile-tabs-are-peers',
    path: 'apps/mobile/src/features/workspace/views/pull-request-merge.tsx',
    valid:
      "export const open = (router, openTab) => { router.push({ pathname: '/walkthrough-step', params: { step: '1' } }); openTab('walkthrough'); };",
    invalid:
      "export const open = (router) => router.navigate({ pathname: '/(tabs)/(walkthrough)/walkthrough-step', params: { step: '1' } });",
    errors: 1,
  },
  {
    rule: 'mobile-tabs-are-peers',
    validPath: 'apps/mobile/src/shared/application/open-tab.ts',
    path: 'apps/mobile/src/shell/sidebar-sections.tsx',
    valid:
      "import { tabHref } from '../rules/tab-href'; export const fallback = (router) => router.navigate(tabHref('files'));",
    invalid:
      "import { tabHref } from '../shared/rules/tab-href'; export const open = (router) => router.navigate(tabHref('files'));",
    errors: 1,
  },
  {
    rule: 'mobile-tabs-are-peers',
    validPath: 'apps/mobile/src/app/+not-found.tsx',
    path: 'apps/mobile/src/shell/app-key-commands.ts',
    valid:
      "import { tabHref } from '../shared/rules/tab-href'; export default function NotFound({ router }) { router.dismissTo(tabHref('walkthrough')); return null; }",
    invalid:
      'export const open = (router, root) => router.navigate(`/(tabs)/(${root})/${root}`);',
    errors: 1,
  },
  {
    rule: 'client-platform-through-ports',
    path: 'packages/client/src/shared/api/transport.ts',
    valid: 'export function address(value: string) { return new URL(value); }',
    invalid: "import { Text } from '@expo/ui';",
    errors: 1,
  },
  {
    rule: 'client-platform-through-ports',
    path: 'packages/client/src/shared/api/transport.ts',
    valid:
      'export function name(platform: { name: string }) { return platform.name; }',
    invalid: 'export const platform = navigator.userAgent;',
    errors: 1,
  },
  {
    rule: 'mobile-native-ui',
    path: 'apps/mobile/src/features/files/views/files-screen.tsx',
    valid:
      "import { Button } from '@expo/ui'; export const Action = () => <Button label='Open' />;",
    invalid:
      "import { Pressable as Button } from 'react-native'; export const Action = () => <Button />;",
    errors: 1,
  },
  {
    rule: 'mobile-native-ui',
    path: 'apps/mobile/src/shell/app-tabs.tsx',
    valid:
      "import { View } from 'react-native'; export const Frame = () => <View />;",
    invalid:
      "import { Platform as System } from 'react-native'; export const kind = System.OS;",
    errors: 1,
  },
  {
    rule: 'mobile-native-ui',
    path: 'apps/mobile/src/features/files/views/files-screen.tsx',
    valid:
      "import {Text} from '../../../components/ui/text'; export const Label = Text;",
    invalid: "export { TextInput as Field } from 'react-native';",
    errors: 1,
  },
  {
    rule: 'mobile-native-ui',
    path: 'apps/mobile/src/shared/menu.ios.tsx',
    valid: "export { Button } from '@expo/ui/swift-ui';",
    invalid:
      "import * as Native from 'react-native'; export const Button = Native.Pressable;",
    errors: 1,
  },
  {
    rule: 'mobile-native-ui',
    path: 'apps/mobile/src/features/files/views/files-screen.tsx',
    valid: "export { Button } from '@expo/ui';",
    invalid: "export { Button } from '@expo/ui/swift-ui';",
    errors: 1,
  },
  {
    rule: 'mobile-system-chrome',
    path: 'apps/mobile/src/features/projects/views/workspace-menu.ios.tsx',
    valid:
      "import { Host, Label } from '@expo/ui/swift-ui'; import { labelStyle } from '@expo/ui/swift-ui/modifiers'; export const menu = <Host matchContents><Label title='Workspace' modifiers={[labelStyle('iconOnly')]} /></Host>;",
    invalid:
      "import { Host, Label } from '@expo/ui/swift-ui'; import { font, frame } from '@expo/ui/swift-ui/modifiers'; import { Stack } from 'expo-router'; export const menu = <Stack.Toolbar.View hidesSharedBackground><Host style={{ width: 44, height: 44 }}><Label title='Workspace' modifiers={[font({ size: 20 }), frame({ width: 28, height: 28 })]} /></Host></Stack.Toolbar.View>;",
    errors: 4,
  },
  {
    rule: 'web-design-tokens',
    path: 'apps/web/src/features/reviews/views/thread-card.tsx',
    valid:
      "export const card = <span className='text-2xs max-narrow:sr-only w-31 [&_code]:text-[0.9em]'>Reply</span>;",
    invalid:
      "export const card = <span className={`text-[11px] max-[720px]:sr-only ${'w-[124px]'}`}>Reply</span>;",
    errors: 2,
  },
  {
    rule: 'mobile-native-ui',
    validPath: 'apps/mobile/src/components/ui/button.tsx',
    path: 'apps/mobile/src/features/files/views/files-screen.tsx',
    valid:
      "import { Pressable as Control, Text, StyleSheet } from 'react-native'; export const Button = () => <Control><Text>Open</Text></Control>;",
    invalid:
      "import { Pressable as Control, Text, StyleSheet } from 'react-native'; export const Button = () => <Control><Text>Open</Text></Control>;",
    errors: 3,
  },
  {
    rule: 'mobile-native-ui',
    path: 'apps/mobile/src/components/ui/input.tsx',
    valid:
      "import { TextInput } from 'react-native'; export const Input = TextInput;",
    invalid: "import { Platform, Modal } from 'react-native';",
    errors: 2,
  },
  {
    rule: 'mobile-native-ui',
    path: 'apps/mobile/src/components/ui/text.tsx',
    valid: "import type { TextProps } from 'react-native';",
    invalid:
      "import * as Native from 'react-native'; export const Text = Native.Text;",
    errors: 1,
  },
  {
    rule: 'mobile-native-ui',
    validPath: 'apps/mobile/src/components/ui/text.tsx',
    path: 'apps/mobile/src/components/ui-copy/text.tsx',
    valid: "import { Text } from 'react-native'; export const Label = Text;",
    invalid: "import { Text } from 'react-native'; export const Label = Text;",
    errors: 1,
  },
  {
    rule: 'mobile-system-chrome',
    path: 'apps/mobile/src/components/ui/button.ios.tsx',
    valid: 'export const button = <View style={{ width: 44, height: 44 }} />;',
    invalid:
      "import { Host } from '@expo/ui/swift-ui'; export const button = <Host style={{ width: 44, height: 44 }} hidesSharedBackground />;",
    errors: 2,
  },
  {
    rule: 'web-design-tokens',
    validPath: 'apps/mobile/src/components/ui/text.tsx',
    path: 'apps/mobile/src/features/files/views/files-screen.tsx',
    valid: "export const text = <Text className='text-[11px]' />;",
    invalid: "export const text = <Text className='text-[11px]' />;",
    errors: 1,
  },
  {
    rule: 'web-views-no-await',
    path: 'apps/mobile/src/features/access/views/settings-screen.tsx',
    valid: 'export const pair = (command: () => void) => command();',
    invalid:
      'export const pair = async (command: () => Promise<void>) => { await command(); };',
    errors: 1,
  },
  ...['parsePatchFiles', 'parseLineType', 'getFiletypeFromFileName'].map(
    (utility) => ({
      rule: 'web-rules-are-pure',
      path: 'packages/client/src/features/changes/rules/diff-lines.ts',
      valid: `import { ${utility} } from '@pierre/diffs/utils/${utility}'; export const parse = ${utility};`,
      invalid: `import { ${utility} } from '@pierre/diffs'; export const parse = ${utility};`,
      errors: 1,
    }),
  ),
  {
    rule: 'web-rules-are-pure',
    path: 'apps/mobile/src/shared/rules/highlight-code.ts',
    valid:
      "import { getFiletypeFromFileName } from '@pierre/diffs/utils/getFiletypeFromFileName'; export const language = getFiletypeFromFileName;",
    invalid:
      "import { createAnnotationElement } from '@pierre/diffs/utils/createAnnotationElement'; export const element = createAnnotationElement;",
    errors: 1,
  },
  {
    rule: 'web-rules-are-pure',
    path: 'packages/client/src/features/access/rules/probe-rule.ts',
    valid:
      'export function readCode(fragment: string) { return new URLSearchParams(fragment).get("c"); }',
    invalid: 'export function readCode() { return window.location.hash; }',
    errors: 2,
  },
  {
    rule: 'web-rules-are-pure',
    path: 'packages/client/src/features/access/rules/index.ts',
    valid: 'export { parsePairingLink } from "./pairing-link.ts";',
    invalid: 'export { Platform } from "react-native";',
    errors: 1,
  },
  {
    rule: 'web-rules-are-pure',
    path: 'apps/web/src/features/access/rules/probe-rule.ts',
    valid:
      'import { parsePairingLink } from "@porcelain/client/access/rules"; import * as Schema from "effect/Schema"; import * as Redacted from "effect/Redacted"; export const readCode = parsePairingLink; export const secret = Redacted.make("secret"); export const shape = Schema.String;',
    invalid:
      'import { Button } from "@porcelain/client/access/views"; export const button = Button;',
    errors: 1,
  },
  {
    rule: 'adapters-never-import-services',
    path: 'apps/server/src/adapters/files/checked-worktree-access-reader.ts',
    valid:
      "import type { WorktreeAccessReader } from '@porcelain/kernel/ports'; export class CheckedWorktreeAccessReader implements WorktreeAccessReader { constructor(private readonly reader: WorktreeAccessReader) {} known(input: WorktreeKey, signal?: AbortSignal) { return this.reader.known(input, signal); } }",
    invalid: `import type { WorktreeCheck } from '@porcelain/kernel/models';
import type { WorktreeAccessReader } from '@porcelain/kernel/ports';
import type { CheckWorktreeService } from '@porcelain/projects/services';

export class CheckedWorktreeAccessReader implements WorktreeAccessReader {
  private readonly checkWorktree: CheckWorktreeService;

  constructor(checkWorktree: CheckWorktreeService) {
    this.checkWorktree = checkWorktree;
  }

  async known(
    input: { worktreeId: string },
    signal?: AbortSignal,
  ): Promise<WorktreeCheck> {
    const worktree = await this.checkWorktree.execute(
      { worktreeId: input.worktreeId },
      signal,
    );
    return { kind: 'found', worktree };
  }

  async forWriting(
    input: { worktreeId: string },
    signal?: AbortSignal,
  ): Promise<WorktreeCheck> {
    const worktree = await this.checkWorktree.execute(
      { worktreeId: input.worktreeId, purpose: 'writing' },
      signal,
    );
    return { kind: 'found', worktree };
  }
}
`,
    errors: 1,
  },
  {
    rule: 'adapters-report-facts',
    path: 'apps/server/src/adapters/files/filesystem-directory-reader.ts',
    valid: filesystemDirectoryReader,
    invalid: filesystemDirectoryReader.replace(
      `        if (found.length === input.limit) {
`,
      `        if (name.toLowerCase() === '.git') continue;
        if (found.length === input.limit) {
`,
    ),
    errors: 1,
  },
  {
    rule: 'adapters-report-facts',
    path: 'apps/server/src/adapters/files/filesystem-directory-reader.ts',
    valid: `import { readdir } from 'node:fs/promises';

export async function entryNames(path: string): Promise<string[]> {
  const names: string[] = [];
  for (const name of await readdir(path)) names.push(name);
  return names;
}
`,
    invalid: `import { readdir } from 'node:fs/promises';

const HIDDEN = '.git' as const;

export async function entryNames(path: string): Promise<string[]> {
  const names: string[] = [];
  for (const name of await readdir(path)) {
    if (name === HIDDEN) continue;
    names.push(name);
  }
  return names;
}
`,
    errors: 1,
  },
  {
    rule: 'adapters-report-facts',
    path: 'apps/server/src/adapters/files/filesystem-directory-reader.ts',
    valid: filesystemDirectoryReader,
    invalid: filesystemDirectoryReader.replace(
      `        if (found.length === input.limit) {
`,
      `        if (['.git'].includes(name)) continue;
        if (found.length === input.limit) {
`,
    ),
    errors: 1,
  },
  {
    rule: 'adapters-report-facts',
    path: 'apps/server/src/adapters/files/filesystem-directory-reader.ts',
    valid: 'lstat(join(full, options.gitDirectoryName));',
    invalid: `lstat(join(full, '.git'))`,
    errors: 1,
  },
  {
    rule: 'bootstrap-constructs-only',
    path: 'apps/server/src/bootstrap/main.ts',
    valid: 'export const application = composeApplication();',
    invalid: `
if (import.meta.main) await runCli();
`,
    errors: 1,
  },
  {
    rule: 'bootstrap-constructs-only',
    path: 'apps/server/src/bootstrap/compose-server.ts',
    valid: `const openServer: OpenServer = async (input) => {
  const useCases = { access, projects, files, changes, reviews, gitActions };
};`,
    invalid: `const openServer: OpenServer = async (input) => {
  for (const job of jobs) job.start();
  const useCases = { access, projects, files, changes, reviews, gitActions };
};`,
    errors: 1,
  },
  {
    rule: 'bootstrap-constructs-only',
    path: 'apps/server/src/bootstrap/compose-server.ts',
    valid: runtimeJobs,
    invalid: `const openServer: OpenServer = async (input) => {
  const jobs: readonly Job[] = [
    new IntervalJob(
      { atStart: true, everyMs: limits.jobs.refreshInventoryMs ?? 60_000 },
    ),
  ];
};`,
    errors: 1,
  },
  {
    rule: 'bootstrap-constructs-only',
    path: 'apps/server/src/bootstrap/compose-server.ts',
    valid: `import type { OpenServer } from '../runtime/start-application.ts';

export const openServer: OpenServer = async (input) => {
  const { settings } = input;
  const { limits } = settings;
  return {
    limits,
    debug: settings.debug,
  };
};
`,
    invalid: `import type { OpenServer } from '../runtime/start-application.ts';

export const openServer: OpenServer = async (input) => {
  const { settings } = input;
  const { limits } = settings;
  const { env } = process;
  return {
    limits,
    debug: env.PORCELAIN_DEBUG === '1',
  };
};
`,
    errors: 1,
  },
  {
    rule: 'bootstrap-constructs-only',
    path: 'apps/server/src/bootstrap/compose-server.ts',
    valid: runtimeUseCases,
    invalid: `const openServer: OpenServer = async (input) => {
  const useCases = { access, projects, files, changes, reviews, gitActions };
  return {
    jobs,
    debug: globalThis.process.env.PORCELAIN_DEBUG === '1',
  };
};`,
    errors: 1,
  },
  {
    rule: 'bootstrap-constructs-only',
    path: 'apps/server/src/bootstrap/compose-server.ts',
    valid: runtimeJobs,
    invalid: `const openServer: OpenServer = async (input) => {
  const jobs: readonly Job[] = [
    new IntervalJob(
      { atStart: true, everyMs: limits.jobs.refreshInventoryMs || 60_000 },
    ),
  ];
};`,
    errors: 1,
  },
  {
    rule: 'bootstrap-constructs-only',
    path: 'apps/server/src/bootstrap/compose-server.ts',
    valid: runtimeUseCases,
    invalid: `const openServer: OpenServer = async (input) => {
  const useCases = { access, projects, files, changes, reviews, gitActions };
  return {
    jobs,
    debug: process.env.PORCELAIN_DEBUG === '1',
  };
};`,
    errors: 1,
  },
  {
    rule: 'cross-domain-through-use-cases',
    path: 'packages/reviews/src/ports/review-status-reader.ts',
    valid:
      "import type { ReviewEvidence } from '../models/review-evidence.ts'; export interface ReviewStatusReader { read(input: ReviewKey, signal?: AbortSignal): Promise<ReviewEvidence>; }",
    invalid: `import type { WorktreeKey } from '@porcelain/kernel/models';
import type { ReviewEvidence } from '../models/review-evidence.ts';

export interface ReviewStatusReader {
  execute(input: WorktreeKey, signal?: AbortSignal): Promise<ReviewEvidence>;
}
`,
    errors: 1,
  },
  {
    rule: 'events-from-use-cases',
    path: 'apps/server/src/runtime/live-updates/watch-worktrees.ts',
    valid: fixtureWatchWorktreesEventsFromUseCases,
    invalid:
      fixtureWatchWorktreesEventsFromUseCases +
      `\nimport { EventPublisher } from '../../ports/event-publisher.ts';
export const direct = Effect.flatMap(EventPublisher, (events) => events.worktreeChanged({ worktreeId: 'one', change: 'git' }));`,
    errors: 1,
  },
  ...[
    `export const direct = Effect.flatMap(Publisher, (events) => events.inventoryChanged());`,
    `const alias = Publisher; export const second = NativeLayer.effect(alias, Effect.succeed({}));`,
    `import * as Events from '../../ports/event-publisher.ts'; export const direct = Effect.flatMap(Events.EventPublisher, (events) => events.inventoryChanged());`,
  ].map((invalid) => ({
    rule: 'events-from-use-cases',
    path: 'apps/server/src/adapters/events/web-socket-event-publisher.ts',
    valid: fixtureNativeEventPublisherLayer,
    invalid: fixtureNativeEventPublisherLayer + invalid,
    errors: 1,
  })),

  {
    rule: 'fakes-store',
    path: 'packages/reviews/spec/fakes/in-memory-comment-seen-store.ts',
    valid:
      'export class InMemoryCommentSeenStore { private readonly seen = new Map<string, number>(); write(input: {worktreeId: string; seenThrough: number}) { this.seen.set(input.worktreeId, input.seenThrough); } }',
    invalid:
      'export class InMemoryCommentSeenStore { private readonly seen = new Map<string, number>(); write(input: {worktreeId: string; seenThrough: number}) {     if ((this.seen.get(input.worktreeId) ?? 0) > input.seenThrough) return;\n    this.seen.set(input.worktreeId, input.seenThrough); } }',
    errors: 1,
  },
  ...[
    {
      invalid: commentSeenStore
        .replace(
          `    this.seen.set(input.worktreeId, input.seenThrough);
`,
          `    this.saves.push(input);
    this.seen.set(input.worktreeId, input.seenThrough);
`,
        )
        .replace(
          `  private readonly seen = new Map<string, number>();

`,
          `  private readonly seen = new Map<string, number>();
  readonly saves: { worktreeId: string; seenThrough: number }[] = [];

`,
        ),
      errors: 1,
    },
    {
      invalid: commentSeenStore
        .replace(
          `    this.seen.set(input.worktreeId, input.seenThrough);
`,
          `    this.saves = [...this.saves, input];
    this.seen.set(input.worktreeId, input.seenThrough);
`,
        )
        .replace(
          `  private readonly seen = new Map<string, number>();

`,
          `  private readonly seen = new Map<string, number>();
  saves: { worktreeId: string; seenThrough: number }[] = [];

`,
        ),
      errors: 2,
    },
    {
      invalid: commentSeenStore.replace(
        `    this.seen.set(input.worktreeId, input.seenThrough);
`,
        `    const stored = this.seen.get(input.worktreeId);
    (stored === undefined || stored < input.seenThrough) &&
      this.seen.set(input.worktreeId, input.seenThrough);
`,
      ),
      errors: 1,
    },
    {
      invalid: commentSeenStore
        .replace(
          `    this.seen.set(input.worktreeId, input.seenThrough);
`,
          `    this.#count++;
    this.#calls.set(\`save:\${this.#count}\`, input.seenThrough);
    const stored = this.seen.get(input.worktreeId);
    stored === undefined && this.seen.set(input.worktreeId, input.seenThrough);
    stored ?? this.seen.set(input.worktreeId, input.seenThrough);
    [stored ?? 0]
      .filter((known) => known < input.seenThrough)
      .forEach(() => this.seen.set(input.worktreeId, input.seenThrough));
`,
        )
        .replace(
          `  private readonly seen = new Map<string, number>();

`,
          `  private readonly seen = new Map<string, number>();
  #count = 0;
  readonly #calls = new Map<string, number>();

  calls(): number {
    return this.#count + this.#calls.size;
  }

`,
        ),
      errors: 5,
    },
    {
      invalid: commentSeenStore.replace(
        `    this.seen.set(input.worktreeId, input.seenThrough);
`,
        `    [this.seen.get(input.worktreeId) ?? 0]
      .filter((stored) => stored < input.seenThrough)
      .forEach(() => this.seen.set(input.worktreeId, input.seenThrough));
`,
      ),
      errors: 1,
    },
    {
      invalid: commentSeenStore
        .replace(
          `    this.seen.set(input.worktreeId, input.seenThrough);
`,
          `    this.counter.calls = input.seenThrough;
    this.seen.set(input.worktreeId, input.seenThrough);
`,
        )
        .replace(
          `  private readonly seen = new Map<string, number>();

`,
          `  private readonly seen = new Map<string, number>();
  private readonly counter = { calls: 0 };

`,
        ),
      errors: 1,
    },
    {
      invalid: commentSeenStore.replace(
        `    this.seen.set(input.worktreeId, input.seenThrough);
`,
        `    this.seen.get(input.worktreeId) ??
      this.seen.set(input.worktreeId, input.seenThrough);
`,
      ),
      errors: 1,
    },
    {
      invalid: commentSeenStore
        .replace(
          `    this.seen.set(input.worktreeId, input.seenThrough);
`,
          `    this.#calls.set(\`save:\${this.seen.size}\`, input.seenThrough);
    this.seen.set(input.worktreeId, input.seenThrough);
`,
        )
        .replace(
          `  private readonly seen = new Map<string, number>();

`,
          `  private readonly seen = new Map<string, number>();
  readonly #calls = new Map<string, number>();

  calls(): number {
    return this.#calls.size;
  }

`,
        ),
      errors: 1,
    },
    {
      invalid: commentSeenStore
        .replace(
          `    this.seen.set(input.worktreeId, input.seenThrough);
`,
          `    this.#count++;
    this.seen.set(input.worktreeId, input.seenThrough);
`,
        )
        .replace(
          `  private readonly seen = new Map<string, number>();

`,
          `  private readonly seen = new Map<string, number>();
  #count = 0;

  calls(): number {
    return this.#count;
  }

`,
        ),
      errors: 1,
    },
  ].map(({ invalid, errors }) => ({
    rule: 'fakes-store',
    path: 'packages/reviews/spec/fakes/in-memory-comment-seen-store.ts',
    valid: commentSeenStore,
    invalid,
    errors,
  })),
  {
    rule: 'fakes-store',
    path: 'packages/reviews/spec/fakes/in-memory-comment-seen-store.ts',
    valid:
      'export class InMemoryCommentSeenStore { private readonly seen = new Map<string, number>(); write(input: {worktreeId: string; seenThrough: number}) { this.seen.set(input.worktreeId, input.seenThrough); } }',
    invalid:
      'export class InMemoryCommentSeenStore { private readonly seen = new Map<string, number>(); write(input: {worktreeId: string; seenThrough: number}) {     const current = this.seen.get(input.worktreeId) ?? 0;\n    this.seen.set(\n      input.worktreeId,\n      current > input.seenThrough ? current : input.seenThrough,\n    ); } }',
    errors: 1,
  },
  {
    rule: 'fixture-imports',
    path: 'packages/git/spec/fixtures/capture.ts',
    valid:
      "import {execFileSync} from 'node:child_process'; import {writeFileSync} from 'node:fs'; writeFileSync('status.txt', execFileSync('git', ['status']));",
    invalid: `import { parseGitStatus } from '../../src/inspection/parsers/parse-git-status.ts';

parseGitStatus(Buffer.from(''));
`,
    errors: 1,
  },
  {
    rule: 'fixture-imports',
    path: 'packages/git/spec/fixtures/fixture.ts',
    valid:
      "import {readFileSync} from 'node:fs'; export function fixture(name: string) { return readFileSync(new URL(name, import.meta.url)); }",
    invalid: `import { readFileSync } from 'node:fs';
import { isMissing } from '../../src/shared/errors/is-missing.ts';

export function fixtureMissing(error: unknown): boolean {
  return isMissing(error);
}`,
    errors: 1,
  },
  {
    rule: 'fixture-imports',
    path: 'packages/git/spec/fixtures/fixture.ts',
    valid:
      "import {readFileSync} from 'node:fs'; export function fixture(name: string) { return readFileSync(new URL(name, import.meta.url)); }",
    invalid:
      "import { readFileSync } from 'node:fs';\nimport { z } from 'zod';\n  export async function fixture(input: Input, environmentId: string) { return readFileSync(new URL(z.string().parse(name), import.meta.url)); }",
    errors: 1,
  },
  {
    rule: 'fixture-imports',
    path: 'packages/git/spec/fixtures/fixture.ts',
    valid:
      "import type {WorktreeKey} from '@porcelain/kernel/models'; export type CapturedWorktree = WorktreeKey;",
    invalid: `import type { CommandOutput } from '@porcelain/process';
import { readFileSync } from 'node:fs';

export type CapturedOutput = CommandOutput;`,
    errors: 1,
  },
  {
    rule: 'fixture-imports',
    path: 'packages/changes/spec/fixtures/comparisons.ts',
    valid:
      "import type {ReviewComparison} from '../../src/models/review-comparison.ts'; export type CapturedComparison = ReviewComparison;",
    invalid: `import { isRelativePath } from '@porcelain/kernel/rules';
export const probeRule = isRelativePath;
`,
    errors: 1,
  },
  {
    rule: 'imports-by-path',
    path: 'packages/kernel/src/rules/index.ts',
    valid: "export {utf8ByteLength} from './utf8-byte-length.ts';",
    invalid: `import { utf8ByteLength } from './utf8-byte-length.ts';
export { utf8ByteLength };`,
    errors: 2,
  },
  {
    rule: 'imports-by-path',
    path: 'packages/files/src/services/list-directory-service.ts',
    valid: "import type {DirectoryEntry} from '../models/directory-entry.ts';",
    invalid: `import type { DirectoryEntry } from '@porcelain/files/models';`,
    errors: 1,
  },
  {
    rule: 'imports-by-path',
    path: 'packages/files/src/services/list-directory-service.ts',
    valid: "import type {DirectoryEntry} from '../models/directory-entry.ts';",
    invalid: `import type { DirectoryEntry } from '../models/index.ts';`,
    errors: 1,
  },

  {
    rule: 'limits-from-settings',
    path: 'apps/server/src/http/routes/files/files-api.ts',
    valid: `import type { Limits } from '../../../config/limits.ts';
export function filesRoutes(limits: Limits['http']) {
  return requestBodyLimit(FilesApi.groups.files.endpoints.editFile, limits.editFileBodyBytes);
}`,
    invalid: `import { LIMITS } from '../../../config/limits.ts';
export function filesRoutes() {
  return requestBodyLimit(FilesApi.groups.files.endpoints.editFile, LIMITS.http.editFileBodyBytes);
}`,
    errors: 1,
  },

  {
    rule: 'models-are-types',
    path: 'packages/projects/src/models/probe/probe-model.ts',
    valid:
      "import type {ProjectKey} from '../project.ts'; export type ProbeResult = ProjectKey | undefined;",
    invalid: `import type { ProjectKey } from '../project.ts'; export type ProbeResult = ProjectKey | undefined; export function probeKey(projectId: string): ProjectKey { return { projectId }; }`,
    errors: 1,
  },
  {
    rule: 'models-are-types',
    path: 'packages/projects/src/models/probe/probe-model.ts',
    valid: `import { Schema, Struct } from 'effect';
const keySchema = Schema.Struct({ projectId: Schema.mutableKey(Schema.String) });
export const projectSchema = Schema.Struct({ ...Struct.omit(keySchema.fields, []), name: Schema.String });
export const secretSchema = Schema.Struct({ token: Schema.Redacted(Schema.String), failure: Schema.Cause(Schema.Never, Schema.Defect()) });
export type Project = typeof projectSchema.Type;`,
    invalid: `import { Effect, Schema } from 'effect';
export const projectSchema = Schema.Struct({ projectId: Schema.String });
export const readSchema = Effect.succeed('project');`,
    errors: 2,
  },
  {
    rule: 'models-are-types',
    path: 'packages/projects/src/models/probe/probe-model.ts',
    valid: `import { Schema } from 'effect'; export const projectSchema = Schema.Struct({ name: Schema.String });`,
    invalid: `import { Schema } from 'effect'; const resultSchema = process.read(); export const projectSchema = Schema.Struct({ name: resultSchema });`,
    errors: 2,
  },
  {
    rule: 'log-keeps-cause',
    path: 'apps/server/src/adapters/events/watch-host-client.ts',
    valid: `export const prune = remove().pipe(Effect.catch((error) => Effect.logWarning('Old backups stayed', error)));
export const named = remove().pipe(Effect.catch(({ message }) => Effect.logWarning('Old backups stayed', message)));
export const generated = remove().pipe(Effect.catch((error) => Effect.gen(function* () { yield* Effect.logWarning('Old backups stayed', error); })));
export const retried = remove().pipe(Effect.catch(() => retry().pipe(Effect.tapError((error) => Effect.logWarning('Retry failed', error)))));
export const release = ask().pipe(Effect.flatMap((result) => result.failure !== undefined ? Effect.logWarning('Watch stayed').pipe(Effect.annotateLogs({ reason: result.failure })) : Effect.void));
export const released = ask().pipe(Effect.flatMap((result) => result.failure === undefined ? Effect.logInfo('Watch released') : Effect.fail(result.failure)));`,
    invalid: `export const prune = remove().pipe(Effect.catch(() => Effect.logWarning('Old backups stayed')));
export const named = remove().pipe(Effect.catch(({ message }) => Effect.logWarning('Old backups stayed')));
export const release = ask().pipe(Effect.flatMap((result) => result.failure !== undefined ? Effect.logWarning('Watch stayed') : Effect.void));
export const lost = ask().pipe(Effect.flatMap((result) => result.failure === undefined ? Effect.void : Effect.logWarning('Watch stayed')));
export const generated = remove().pipe(Effect.catch(() => Effect.gen(function* () { yield* Effect.logWarning('Old backups stayed'); })));
export const untraced = remove().pipe(Effect.catch(Effect.fnUntraced(function* () { yield* Effect.logWarning('Old backups stayed'); })));`,
    errors: 6,
  },

  {
    rule: 'no-blocking-child-process',
    path: 'apps/server/src/adapters/access/mac-network-command.ts',
    valid:
      "import {runCommand} from '@porcelain/process'; export function readRoute() { return runCommand({executable: '/sbin/route', args: ['-n', 'get', 'default']}); }",
    invalid: `import * as childProcess from 'child_process';
import { execSync as run, spawnSync } from 'node:child_process';

export function readRoute(): string {
  run('/sbin/route -n get default');
  spawnSync('/usr/sbin/scutil', []);
  return childProcess.execFileSync('/sbin/route', ['-n', 'get', 'default'], {
    encoding: 'utf8',
  });
}
`,
    errors: 3,
  },

  {
    rule: 'no-node-globals',
    path: 'packages/files/src/services/list-directory-service.ts',
    valid:
      'if (listing.entries.length > options.maxEntries) throw new DirectoryTooLargeError();',
    invalid: `    if (Buffer.byteLength(JSON.stringify(listing)) > this.options.maxResponseBytes)
import { withoutGitDirectory } from '@porcelain/kernel/rules';`,
    errors: 1,
  },
  {
    rule: 'no-node-globals',
    path: 'packages/access/src/rules/credential.ts',
    valid:
      'export function credential(id: string, secret: string, encoded: string) { return {id, secret, token: `${id}_${encoded}`}; }',
    invalid:
      "export async function fixture(input: Input, environmentId: string) {   const encoded = Buffer.from(secret).toString('base64url');\n  return { id, secret, token: `${kind}_${id}_${encoded}` }; }",
    errors: 1,
  },
  {
    rule: 'no-node-globals',
    path: 'packages/walkthroughs/src/rules/probe-stamp.ts',
    valid: 'export function probeStamp(instant: string) { return instant; }',
    invalid: 'export function probeStamp() { return process.env.HOME; }',
    errors: 1,
  },
  {
    rule: 'no-node-globals',
    path: 'packages/projects/src/rules/probe-stamp.ts',
    valid:
      'export function probeStamp(instant: string, id: string) { return {instant, id}; }',
    invalid: `export function probeStamp(): string {
  console.log(performance.now());
  return crypto.randomUUID();
}
`,
    errors: 3,
  },
  {
    rule: 'no-node-globals',
    path: 'apps/server/src/use-cases/projects/probe-env.ts',
    valid:
      "import { Effect } from 'effect'; export class ProbeEnvUseCase { constructor(private readonly reader: EnvironmentReader) {} execute(): Effect.Effect<string, EnvironmentUnavailableError> { return this.reader.read(); } }",
    invalid:
      "import { Effect } from 'effect';\nexport class ProbeEnvUseCase {\n  execute(): Effect.Effect<string> {\n    const fs = process.getBuiltinModule('node:fs');\n    return fs.readFileSync(`${process.env.HOME ?? ''}/.gitconfig`, 'utf8');\n  }\n}\n",
    errors: 2,
  },
  {
    rule: 'no-null-in-domain',
    path: 'packages/files/src/rules/encode-base64.ts',
    valid:
      "export function encode(binary: string) { return binary === '' ? '' : btoa(binary); }",
    invalid:
      'export async function fixture(input: Input, environmentId: string) {   return binary === "" ? String(null) : btoa(binary); }',
    errors: 1,
  },

  {
    rule: 'no-schema-parse-in-typed-code',
    path: 'packages/files/src/rules/encode-base64.ts',
    valid:
      'export function byteLength(value: Uint8Array) { return value.byteLength; }',
    invalid: `import { decodeUnknownSync as parse } from 'effect/Schema';
const { decodeUnknownResult: parseResult } = Schema;
export function probeParser(value: object): unknown { return Reflect.get(value, "decodeUnknownSync"); }
`,
    errors: 3,
  },
  {
    rule: 'no-schema-parse-in-typed-code',
    path: 'packages/files/src/services/list-directory-service.ts',
    valid:
      "export const execute = Effect.fn('ListDirectoryService.execute')(function* (input: ListDirectoryInput) { return input.path; });",
    invalid:
      "export const execute = Effect.fn('ListDirectoryService.execute')(function* (input: ListDirectoryInput) { Schema.decodeUnknownSync(Schema.String)(input.path); return input.path; });",
    errors: 1,
  },

  {
    rule: 'one-clock',
    path: 'packages/git-actions/src/services/accept-git-action-service.ts',
    valid: 'export const acceptedAt = clock.now();',
    invalid:
      'export const acceptedAt = new Date(Date.parse(clock.now())).toISOString();',
    errors: 2,
  },

  {
    rule: 'root-scripts-import-no-package',
    path: 'scripts/probe-reach.ts',
    valid:
      "import {readFileSync} from 'node:fs'; process.stdout.write(readFileSync('package.json', 'utf8'));",
    invalid: `import { deriveProjectName } from '../packages/projects/src/rules/derive-project-name.ts';

process.stdout.write(\`\${deriveProjectName(undefined, '/tmp/probe')}\\n\`);
`,
    errors: 1,
  },
  {
    rule: 'root-scripts-import-no-package',
    path: 'scripts/probe-reach.ts',
    valid:
      "import { Schema } from 'effect'; process.stdout.write(Schema.decodeUnknownSync(Schema.String)('value'));",
    invalid: `import { redeemPairingResponseSchema } from '@porcelain/contracts/access';

process.stdout.write(\`\${JSON.stringify(redeemPairingResponseSchema.parse({}))}\\n\`);
`,
    errors: 1,
  },
  {
    rule: 'rules-are-pure',
    path: 'packages/reviews/src/rules/review-digests.ts',
    valid:
      'export function summaryAgeMs(createdAt: string, now: string): number { return Date.parse(now) - Date.parse(createdAt); }',
    invalid: `
export function summaryAgeMs(createdAt: string): number {
  return Date.now() - Date.parse(createdAt);
}
`,
    errors: 1,
  },
  {
    rule: 'rules-are-pure',
    path: 'packages/access/src/rules/credential.ts',
    valid:
      'export function issuedAt(instant: string): number { return Date.parse(instant); }',
    invalid: `
export function issuedNow(): number {
  return Reflect.apply(Date.now, undefined, []);
}
`,
    errors: 2,
  },
  {
    rule: 'rules-are-pure',
    path: 'packages/access/src/rules/pairing-grant.ts',
    valid:
      'export function pairingGrantExpired(grant: StoredPairingGrant, now: string): boolean { return Date.parse(grant.expiresAt) < Date.parse(now); }',
    invalid: `
export function pairingGrantExpired(grant: StoredPairingGrant): boolean {
  return Date.parse(grant.expiresAt) < Date.now();
}
`,
    errors: 1,
  },
  {
    rule: 'rules-are-pure',
    path: 'packages/access/src/rules/credential.ts',
    valid: encodedCredential,
    invalid: `import type { CredentialKind, CredentialParts } from '../models/credential.ts';
import { InvalidPairingError } from '../errors/invalid-pairing-error.ts';

export function parseCredential(
  kind: CredentialKind,
  value: string,
): CredentialParts | undefined {
  const parts = new RegExp(\`^\${kind}_(?<id>[0-9a-f-]{36})_(?<secret>[\\\\w-]{43})$\`).exec(value)?.groups;
  return parts?.id && parts.secret
    ? { id: parts.id, secret: parts.secret }
    : undefined;
}

export function credentialFailure(): Error {
  return new InvalidPairingError();
}
`,
    errors: 1,
  },
  {
    rule: 'rules-are-pure',
    path: 'packages/access/src/rules/credential.ts',
    valid:
      "export function credentialFailure() { return {kind: 'malformed'}; }",
    invalid: `
export function credentialFailure(): Error {
  return Error('Malformed credential');
}
`,
    errors: 1,
  },
  {
    rule: 'rules-are-pure',
    path: 'packages/access/src/rules/credential.ts',
    valid:
      'export function secretValid(secret: string): boolean { return secret.length > 0; }',
    invalid: `
export function mintSecret(): string {
  return crypto.getRandomValues(new Uint8Array(32)).toHex();
}
`,
    errors: 1,
  },
  {
    rule: 'rules-are-pure',
    path: 'packages/access/src/rules/credential.ts',
    valid:
      'export function retryJitterMs(baseMs: number, fraction: number): number { return Math.floor(baseMs * fraction); }',
    invalid: `
export function retryJitterMs(baseMs: number): number {
  return Math.floor(baseMs * Math.random());
}
`,
    errors: 1,
  },
  {
    rule: 'rules-are-pure',
    path: 'packages/access/src/rules/credential.ts',
    valid:
      "import {timingSafeEqual} from 'node:crypto'; export function secretsEqual(left: Uint8Array, right: Uint8Array): boolean { return timingSafeEqual(left, right); }",
    invalid: `import { randomBytes } from 'node:crypto';


export function mintSecret(): string {
  return randomBytes(32).toString('base64url');
}
`,
    errors: 1,
  },
  {
    rule: 'rules-are-pure',
    path: 'packages/access/src/rules/credential.ts',
    valid: encodedCredential,
    invalid: `import type { CredentialKind, CredentialParts } from '../models/credential.ts';
import { InvalidPairingError } from '../errors/invalid-pairing-error.ts';

export function parseCredential(
  kind: CredentialKind,
  value: string,
): CredentialParts | undefined {
  const parts = new RegExp(\`^\${kind}_(?<id>[0-9a-f-]{36})_(?<secret>[\\\\w-]{43})$\`).exec(value)?.groups;
  if (!parts?.id || !parts.secret) throw new InvalidPairingError();
  return { id: parts.id, secret: parts.secret };
}
`,
    errors: 2,
  },
  {
    rule: 'rules-are-pure',
    path: 'packages/projects/src/rules/probe-day.ts',
    valid:
      "export function probeDay(instant: string): string { return instant.slice(0, 'YYYY-MM-DD'.length); }",
    invalid: `export function probeDay(instant: string): string {
  return Intl.DateTimeFormat('en').format(new Date(instant));
}
`,
    errors: 1,
  },

  {
    rule: 'spec-asserts',
    path: 'packages/projects/src/rules/derive-project-name.spec.ts',
    valid:
      "describe('deriveProjectName', () => { it('names a project after its folder', () => { expect(deriveProjectName(undefined, '/srv/app')).toBe('app'); }); });",
    invalid: `
const RUNS = [].length > 0;

describe('deriveProjectName probe', () => {
  if (RUNS)
    it('never registers', () => {
      expect(deriveProjectName(undefined, '/srv/app')).toBe('api');
    });
});
`,
    errors: 1,
  },
  {
    rule: 'spec-asserts',
    path: 'packages/projects/src/rules/derive-project-name.spec.ts',
    valid:
      "describe('deriveProjectName', () => { it.each([['/srv/app', 'app'], ['/srv/api', 'api']])('names %s as %s', (path, expected) => { expect(deriveProjectName(undefined, path)).toBe(expected); }); });",
    invalid: `
describe('deriveProjectName probe', () => {
  it('names every project after its folder', () => {
    ['/srv/app', '/srv/api'].map((path) =>
      expect(deriveProjectName(undefined, path)).toBe(path.slice(5)),
    );
  });
});
`,
    errors: 1,
  },
  {
    rule: 'spec-asserts',
    path: 'packages/projects/src/rules/derive-project-name.spec.ts',
    valid:
      "describe('deriveProjectName', () => { it('names a project after its folder', () => { expect(deriveProjectName(undefined, '/srv/app')).toBe('app'); }); });",
    invalid: `
describe('deriveProjectName probe', () => {
  it('names a project after its folder', () => {
    expect(deriveProjectName(undefined, '/srv/app'));
  });
});
`,
    errors: 1,
  },
  {
    rule: 'spec-asserts',
    path: 'apps/server/spec/integration/access-health.integration.ts',
    valid:
      "import { apiErrorSchema } from '@porcelain/contracts/shared';\nimport { expect } from 'vite-plus/test';\nimport { z } from 'zod';\nimport { worktreeNotFound } from '../kit/answers.ts';\nimport { test } from '../kit/server-test.ts';\nimport { record, text } from '../kit/session.ts';\n\nconst unknownChanges = () => ({ method: 'GET', path: `/api/worktrees/${'0'.repeat(32)}/changes` });\nconst health = () => ({ method: 'GET', path: '/api/health' });\n\ntest('the changes of an unknown worktree are refused', async ({ session }) => {\n  const response = await session.send(unknownChanges());\n  const body = record(response.body);\n  expect(response.status).toBe(404);\n  expect(response.body).toStrictEqual(worktreeNotFound);\n});\n",
    invalid:
      "import { apiErrorSchema } from '@porcelain/contracts/shared';\nimport { expect } from 'vite-plus/test';\nimport { z } from 'zod';\nimport { worktreeNotFound } from '../kit/answers.ts';\nimport { test } from '../kit/server-test.ts';\nimport { record, text } from '../kit/session.ts';\n\nconst unknownChanges = () => ({ method: 'GET', path: `/api/worktrees/${'0'.repeat(32)}/changes` });\nconst health = () => ({ method: 'GET', path: '/api/health' });\n\ntest('the changes of an unknown worktree are refused', async ({ session }) => {\n  const response = await session.send(unknownChanges());\n  const body = record(response.body);\n  expect(response.status).toBe(response.status);\n  expect(response.body).toStrictEqual(response.body);\n});\n",
    errors: 1,
  },
  {
    rule: 'spec-asserts',
    path: 'apps/server/spec/integration/access-health.integration.ts',
    valid:
      "import { apiErrorSchema } from '@porcelain/contracts/shared';\nimport { expect } from 'vite-plus/test';\nimport { z } from 'zod';\nimport { worktreeNotFound } from '../kit/answers.ts';\nimport { test } from '../kit/server-test.ts';\nimport { record, text } from '../kit/session.ts';\n\nconst unknownChanges = () => ({ method: 'GET', path: `/api/worktrees/${'0'.repeat(32)}/changes` });\nconst health = () => ({ method: 'GET', path: '/api/health' });\n\ntest('the changes of an unknown worktree are refused', async ({ session }) => {\n  const response = await session.send(unknownChanges());\n  const body = record(response.body);\n  expect(response.body).toStrictEqual(worktreeNotFound);\n});\n",
    invalid:
      "import { apiErrorSchema } from '@porcelain/contracts/shared';\nimport { expect } from 'vite-plus/test';\nimport { z } from 'zod';\nimport { worktreeNotFound } from '../kit/answers.ts';\nimport { test } from '../kit/server-test.ts';\nimport { record, text } from '../kit/session.ts';\n\nconst unknownChanges = () => ({ method: 'GET', path: `/api/worktrees/${'0'.repeat(32)}/changes` });\nconst health = () => ({ method: 'GET', path: '/api/health' });\n\ntest('the changes of an unknown worktree are refused', async ({ session }) => {\n  const response = await session.send(unknownChanges());\n  const body = record(response.body);\n  expect(response.body).not.toStrictEqual('sentinel');\n});\n",
    errors: 1,
  },
  {
    rule: 'spec-asserts',
    path: 'apps/server/spec/integration/access-health.integration.ts',
    valid: apiErrorCases,
    invalid:
      "import { apiErrorSchema } from '@porcelain/contracts/shared';\nimport { expect } from 'vite-plus/test';\nimport { z } from 'zod';\nimport { worktreeNotFound } from '../kit/answers.ts';\nimport { test } from '../kit/server-test.ts';\nimport { record, text } from '../kit/session.ts';\n\nconst unknownChanges = () => ({ method: 'GET', path: `/api/worktrees/${'0'.repeat(32)}/changes` });\nconst health = () => ({ method: 'GET', path: '/api/health' });\n\ntest('the changes of an unknown worktree are refused with the error contract', async ({ session }) => {\n  const response = await session.send(unknownChanges());\n  const body = record(response.body);\n  expect(response.body).toEqual(expect.schemaMatching(z.unknown()));\n});\n",
    errors: 1,
  },
  {
    rule: 'spec-asserts',
    path: 'apps/server/spec/integration/access-health.integration.ts',
    valid:
      "import { apiErrorSchema } from '@porcelain/contracts/shared';\nimport { expect } from 'vite-plus/test';\nimport { z } from 'zod';\nimport { worktreeNotFound } from '../kit/answers.ts';\nimport { test } from '../kit/server-test.ts';\nimport { record, text } from '../kit/session.ts';\n\nconst unknownChanges = () => ({ method: 'GET', path: `/api/worktrees/${'0'.repeat(32)}/changes` });\nconst health = () => ({ method: 'GET', path: '/api/health' });\n\ntest('the changes of an unknown worktree are refused', async ({ session }) => {\n  const response = await session.send(unknownChanges());\n  const body = record(response.body);\n  expect(body.statusCode).toBe(404);\n});\n",
    invalid:
      "import { apiErrorSchema } from '@porcelain/contracts/shared';\nimport { expect } from 'vite-plus/test';\nimport { z } from 'zod';\nimport { worktreeNotFound } from '../kit/answers.ts';\nimport { test } from '../kit/server-test.ts';\nimport { record, text } from '../kit/session.ts';\n\nconst unknownChanges = () => ({ method: 'GET', path: `/api/worktrees/${'0'.repeat(32)}/changes` });\nconst health = () => ({ method: 'GET', path: '/api/health' });\n\ntest('the changes of an unknown worktree are refused', async ({ session }) => {\n  const response = await session.send(unknownChanges());\n  const body = record(response.body);\n  expect({ refused: body.statusCode !== 200, statusCode: body.statusCode }).toStrictEqual({ refused: true, statusCode: 404 });\n});\n",
    errors: 1,
  },
  {
    rule: 'spec-asserts',
    path: 'apps/server/spec/integration/access-health.integration.ts',
    valid:
      "import { apiErrorSchema } from '@porcelain/contracts/shared';\nimport { expect } from 'vite-plus/test';\nimport { z } from 'zod';\nimport { worktreeNotFound } from '../kit/answers.ts';\nimport { test } from '../kit/server-test.ts';\nimport { record, text } from '../kit/session.ts';\n\nconst unknownChanges = () => ({ method: 'GET', path: `/api/worktrees/${'0'.repeat(32)}/changes` });\nconst health = () => ({ method: 'GET', path: '/api/health' });\n\ntest('the changes of an unknown worktree are refused', async ({ session }) => {\n  const response = await session.send(unknownChanges());\n  const body = record(response.body);\n  expect(body.error).toBe('Not Found');\n});\n",
    invalid:
      "import { apiErrorSchema } from '@porcelain/contracts/shared';\nimport { expect } from 'vite-plus/test';\nimport { z } from 'zod';\nimport { worktreeNotFound } from '../kit/answers.ts';\nimport { test } from '../kit/server-test.ts';\nimport { record, text } from '../kit/session.ts';\n\nconst unknownChanges = () => ({ method: 'GET', path: `/api/worktrees/${'0'.repeat(32)}/changes` });\nconst health = () => ({ method: 'GET', path: '/api/health' });\n\ntest('the changes of an unknown worktree are refused', async ({ session }) => {\n  const response = await session.send(unknownChanges());\n  const body = record(response.body);\n  expect('Not').toBe('Not');\n});\n",
    errors: 1,
  },
  {
    rule: 'spec-asserts',
    path: 'apps/server/spec/integration/access-health.integration.ts',
    valid:
      "import { apiErrorSchema } from '@porcelain/contracts/shared';\nimport { expect } from 'vite-plus/test';\nimport { z } from 'zod';\nimport { worktreeNotFound } from '../kit/answers.ts';\nimport { test } from '../kit/server-test.ts';\nimport { record, text } from '../kit/session.ts';\n\nconst unknownChanges = () => ({ method: 'GET', path: `/api/worktrees/${'0'.repeat(32)}/changes` });\nconst health = () => ({ method: 'GET', path: '/api/health' });\n\ntest('the changes of an unknown worktree are refused', async ({ session }) => {\n  const response = await session.send(unknownChanges());\n  const body = record(response.body);\n  expect(response.body).toStrictEqual({ ...worktreeNotFound });\n});\n",
    invalid:
      "import { apiErrorSchema } from '@porcelain/contracts/shared';\nimport { expect } from 'vite-plus/test';\nimport { z } from 'zod';\nimport { worktreeNotFound } from '../kit/answers.ts';\nimport { test } from '../kit/server-test.ts';\nimport { record, text } from '../kit/session.ts';\n\nconst unknownChanges = () => ({ method: 'GET', path: `/api/worktrees/${'0'.repeat(32)}/changes` });\nconst health = () => ({ method: 'GET', path: '/api/health' });\n\ntest('the changes of an unknown worktree are refused', async ({ session }) => {\n  const response = await session.send(unknownChanges());\n  const body = record(response.body);\n  expect(response.body).toStrictEqual({ ...record(response.body) });\n});\n",
    errors: 1,
  },
  {
    rule: 'spec-asserts',
    path: 'apps/server/spec/integration/access-health.integration.ts',
    valid:
      "import { apiErrorSchema } from '@porcelain/contracts/shared';\nimport { expect } from 'vite-plus/test';\nimport { z } from 'zod';\nimport { worktreeNotFound } from '../kit/answers.ts';\nimport { test } from '../kit/server-test.ts';\nimport { record, text } from '../kit/session.ts';\n\nconst unknownChanges = () => ({ method: 'GET', path: `/api/worktrees/${'0'.repeat(32)}/changes` });\nconst health = () => ({ method: 'GET', path: '/api/health' });\n\ntest('the changes of an unknown worktree are refused as JSON', async ({ session }) => {\n  const response = await session.send(unknownChanges());\n  const body = record(response.body);\n  expect(response.headers['content-type']).toBe('application/json; charset=utf-8');\n});\n",
    invalid:
      "import { apiErrorSchema } from '@porcelain/contracts/shared';\nimport { expect } from 'vite-plus/test';\nimport { z } from 'zod';\nimport { worktreeNotFound } from '../kit/answers.ts';\nimport { test } from '../kit/server-test.ts';\nimport { record, text } from '../kit/session.ts';\n\nconst unknownChanges = () => ({ method: 'GET', path: `/api/worktrees/${'0'.repeat(32)}/changes` });\nconst health = () => ({ method: 'GET', path: '/api/health' });\n\ntest('the changes of an unknown worktree are refused as JSON', async ({ session }) => {\n  const response = await session.send(unknownChanges());\n  const body = record(response.body);\n  expect(response.headers['content-type']).toBe(response.headers['content-type']);\n});\n",
    errors: 1,
  },
  {
    rule: 'spec-asserts',
    path: 'apps/server/spec/integration/access-health.integration.ts',
    valid:
      "import { apiErrorSchema } from '@porcelain/contracts/shared';\nimport { expect } from 'vite-plus/test';\nimport { z } from 'zod';\nimport { worktreeNotFound } from '../kit/answers.ts';\nimport { test } from '../kit/server-test.ts';\nimport { record, text } from '../kit/session.ts';\n\nconst unknownChanges = () => ({ method: 'GET', path: `/api/worktrees/${'0'.repeat(32)}/changes` });\nconst health = () => ({ method: 'GET', path: '/api/health' });\n\ntest('the changes of an unknown worktree are refused', async ({ session }) => {\n  const response = await session.send(unknownChanges());\n  const body = record(response.body);\n  expect({ wrapped: response.body }).toStrictEqual({ wrapped: worktreeNotFound });\n});\n",
    invalid:
      "import { apiErrorSchema } from '@porcelain/contracts/shared';\nimport { expect } from 'vite-plus/test';\nimport { z } from 'zod';\nimport { worktreeNotFound } from '../kit/answers.ts';\nimport { test } from '../kit/server-test.ts';\nimport { record, text } from '../kit/session.ts';\n\nconst unknownChanges = () => ({ method: 'GET', path: `/api/worktrees/${'0'.repeat(32)}/changes` });\nconst health = () => ({ method: 'GET', path: '/api/health' });\n\ntest('the changes of an unknown worktree are refused', async ({ session }) => {\n  const response = await session.send(unknownChanges());\n  const body = record(response.body);\n  expect({ wrapped: response.body }).toStrictEqual({ wrapped: body });\n});\n",
    errors: 1,
  },
  {
    rule: 'spec-asserts',
    path: 'apps/server/spec/integration/access-health.integration.ts',
    valid: apiErrorCases,
    invalid:
      "import { apiErrorSchema } from '@porcelain/contracts/shared';\nimport { expect } from 'vite-plus/test';\nimport { z } from 'zod';\nimport { worktreeNotFound } from '../kit/answers.ts';\nimport { test } from '../kit/server-test.ts';\nimport { record, text } from '../kit/session.ts';\n\nconst unknownChanges = () => ({ method: 'GET', path: `/api/worktrees/${'0'.repeat(32)}/changes` });\nconst health = () => ({ method: 'GET', path: '/api/health' });\n\ntest('the changes of an unknown worktree are refused with the error contract', async ({ session }) => {\n  const response = await session.send(unknownChanges());\n  const body = record(response.body);\n  expect(response.body).toEqual(expect.schemaMatching(apiErrorSchema.partial()));\n});\n",
    errors: 1,
  },
  {
    rule: 'spec-asserts',
    path: 'apps/server/spec/integration/access-health.integration.ts',
    valid:
      "import { apiErrorSchema } from '@porcelain/contracts/shared';\nimport { expect } from 'vite-plus/test';\nimport { z } from 'zod';\nimport { worktreeNotFound } from '../kit/answers.ts';\nimport { test } from '../kit/server-test.ts';\nimport { record, text } from '../kit/session.ts';\n\nconst unknownChanges = () => ({ method: 'GET', path: `/api/worktrees/${'0'.repeat(32)}/changes` });\nconst health = () => ({ method: 'GET', path: '/api/health' });\n\ntest('the changes of an unknown worktree are refused', async ({ session }) => {\n  const response = await session.send(unknownChanges());\n  const body = record(response.body);\n  expect([body.statusCode, body.message]).toStrictEqual([404, 'Worktree not found']);\n});\n",
    invalid:
      "import { apiErrorSchema } from '@porcelain/contracts/shared';\nimport { expect } from 'vite-plus/test';\nimport { z } from 'zod';\nimport { worktreeNotFound } from '../kit/answers.ts';\nimport { test } from '../kit/server-test.ts';\nimport { record, text } from '../kit/session.ts';\n\nconst unknownChanges = () => ({ method: 'GET', path: `/api/worktrees/${'0'.repeat(32)}/changes` });\nconst health = () => ({ method: 'GET', path: '/api/health' });\n\ntest('the changes of an unknown worktree are refused', async ({ session }) => {\n  const response = await session.send(unknownChanges());\n  const body = record(response.body);\n  expect([body.statusCode, typeof body.message === 'string']).toStrictEqual([404, true]);\n});\n",
    errors: 1,
  },
  {
    rule: 'spec-asserts',
    path: 'apps/server/spec/integration/access-health.integration.ts',
    valid:
      "import { apiErrorSchema } from '@porcelain/contracts/shared';\nimport { expect } from 'vite-plus/test';\nimport { z } from 'zod';\nimport { worktreeNotFound } from '../kit/answers.ts';\nimport { test } from '../kit/server-test.ts';\nimport { record, text } from '../kit/session.ts';\n\nconst unknownChanges = () => ({ method: 'GET', path: `/api/worktrees/${'0'.repeat(32)}/changes` });\nconst health = () => ({ method: 'GET', path: '/api/health' });\n\ntest('the changes of an unknown worktree are refused', async ({ session }) => {\n  const response = await session.send(unknownChanges());\n  const body = record(response.body);\n  expect(text(body.message)).toBe('Worktree not found');\n});\n",
    invalid:
      "import { apiErrorSchema } from '@porcelain/contracts/shared';\nimport { expect } from 'vite-plus/test';\nimport { z } from 'zod';\nimport { worktreeNotFound } from '../kit/answers.ts';\nimport { test } from '../kit/server-test.ts';\nimport { record, text } from '../kit/session.ts';\n\nconst unknownChanges = () => ({ method: 'GET', path: `/api/worktrees/${'0'.repeat(32)}/changes` });\nconst health = () => ({ method: 'GET', path: '/api/health' });\n\ntest('the changes of an unknown worktree are refused', async ({ session }) => {\n  const response = await session.send(unknownChanges());\n  const body = record(response.body);\n  expect(text(body.message).split(' ')[0]).toBe('Worktree');\n});\n",
    errors: 1,
  },
  {
    rule: 'spec-asserts',
    path: 'apps/server/spec/integration/access-health.integration.ts',
    valid:
      "import { apiErrorSchema } from '@porcelain/contracts/shared';\nimport { expect } from 'vite-plus/test';\nimport { z } from 'zod';\nimport { worktreeNotFound } from '../kit/answers.ts';\nimport { test } from '../kit/server-test.ts';\nimport { record, text } from '../kit/session.ts';\n\nconst unknownChanges = () => ({ method: 'GET', path: `/api/worktrees/${'0'.repeat(32)}/changes` });\nconst health = () => ({ method: 'GET', path: '/api/health' });\n\ntest('the changes of an unknown worktree are refused', async ({ session }) => {\n  const response = await session.send(unknownChanges());\n  const body = record(response.body);\n  expect(response.status).not.toBe(200);\n  expect(body.error).toBe('Not Found');\n});\n",
    invalid:
      "import { apiErrorSchema } from '@porcelain/contracts/shared';\nimport { expect } from 'vite-plus/test';\nimport { z } from 'zod';\nimport { worktreeNotFound } from '../kit/answers.ts';\nimport { test } from '../kit/server-test.ts';\nimport { record, text } from '../kit/session.ts';\n\nconst unknownChanges = () => ({ method: 'GET', path: `/api/worktrees/${'0'.repeat(32)}/changes` });\nconst health = () => ({ method: 'GET', path: '/api/health' });\n\ntest('the changes of an unknown worktree are refused', async ({ session }) => {\n  const response = await session.send(unknownChanges());\n  const body = record(response.body);\n  expect(response.status).not.toBe(record(response.body).error);\n});\n",
    errors: 1,
  },
  {
    rule: 'spec-asserts',
    path: 'apps/server/spec/integration/access-health.integration.ts',
    valid:
      "import { apiErrorSchema } from '@porcelain/contracts/shared';\nimport { expect } from 'vite-plus/test';\nimport { z } from 'zod';\nimport { worktreeNotFound } from '../kit/answers.ts';\nimport { test } from '../kit/server-test.ts';\nimport { record, text } from '../kit/session.ts';\n\nconst unknownChanges = () => ({ method: 'GET', path: `/api/worktrees/${'0'.repeat(32)}/changes` });\nconst health = () => ({ method: 'GET', path: '/api/health' });\n\ntest('the health route answers', async ({ session }) => {\n  const response = await session.send(health());\n  const body = record(response.body);\n  expect(response.status).toBe(200);\n  expect(body.status).toBe('ok');\n});\n",
    invalid:
      "import { apiErrorSchema } from '@porcelain/contracts/shared';\nimport { expect } from 'vite-plus/test';\nimport { z } from 'zod';\nimport { worktreeNotFound } from '../kit/answers.ts';\nimport { test } from '../kit/server-test.ts';\nimport { record, text } from '../kit/session.ts';\n\nconst unknownChanges = () => ({ method: 'GET', path: `/api/worktrees/${'0'.repeat(32)}/changes` });\nconst health = () => ({ method: 'GET', path: '/api/health' });\n\ntest('the health route answers', async ({ session }) => {\n  const response = await session.send(health());\n  const body = record(response.body);\n  const again = await session.send(health());\n  expect(response.status).toBe(again.status);\n  expect(response.body).toStrictEqual(again.body);\n});\n",
    errors: 1,
  },
  {
    rule: 'spec-asserts',
    path: 'apps/server/spec/integration/access-health.integration.ts',
    valid:
      "import { apiErrorSchema } from '@porcelain/contracts/shared';\nimport { expect } from 'vite-plus/test';\nimport { z } from 'zod';\nimport { worktreeNotFound } from '../kit/answers.ts';\nimport { test } from '../kit/server-test.ts';\nimport { record, text } from '../kit/session.ts';\n\nconst unknownChanges = () => ({ method: 'GET', path: `/api/worktrees/${'0'.repeat(32)}/changes` });\nconst health = () => ({ method: 'GET', path: '/api/health' });\n\ntest('the health route answers', async ({ session }) => {\n  const response = await session.send(health());\n  const body = record(response.body);\n  expect(body.status).toMatch(/^ok$/);\n});\n",
    invalid:
      "import { apiErrorSchema } from '@porcelain/contracts/shared';\nimport { expect } from 'vite-plus/test';\nimport { z } from 'zod';\nimport { worktreeNotFound } from '../kit/answers.ts';\nimport { test } from '../kit/server-test.ts';\nimport { record, text } from '../kit/session.ts';\n\nconst unknownChanges = () => ({ method: 'GET', path: `/api/worktrees/${'0'.repeat(32)}/changes` });\nconst health = () => ({ method: 'GET', path: '/api/health' });\n\ntest('the health route answers', async ({ session }) => {\n  const response = await session.send(health());\n  const body = record(response.body);\n  expect(body.status).toMatch(/(?:)/);\n});\n",
    errors: 1,
  },
  {
    rule: 'spec-asserts',
    path: 'apps/server/spec/integration/access-health.integration.ts',
    valid:
      "import { apiErrorSchema } from '@porcelain/contracts/shared';\nimport { expect } from 'vite-plus/test';\nimport { z } from 'zod';\nimport { worktreeNotFound } from '../kit/answers.ts';\nimport { test } from '../kit/server-test.ts';\nimport { record, text } from '../kit/session.ts';\n\nconst unknownChanges = () => ({ method: 'GET', path: `/api/worktrees/${'0'.repeat(32)}/changes` });\nconst health = () => ({ method: 'GET', path: '/api/health' });\n\ntest('the health route answers', async ({ session }) => {\n  const response = await session.send(health());\n  const body = record(response.body);\n  expect(response.status).toBe(200);\n});\n",
    invalid:
      "import { apiErrorSchema } from '@porcelain/contracts/shared';\nimport { expect } from 'vite-plus/test';\nimport { z } from 'zod';\nimport { worktreeNotFound } from '../kit/answers.ts';\nimport { test } from '../kit/server-test.ts';\nimport { record, text } from '../kit/session.ts';\n\nconst unknownChanges = () => ({ method: 'GET', path: `/api/worktrees/${'0'.repeat(32)}/changes` });\nconst health = () => ({ method: 'GET', path: '/api/health' });\n\ntest('the health route answers', async ({ session }) => {\n  const response = await session.send(health());\n  const body = record(response.body);\n  await session.send(health());\n});\n",
    errors: 1,
  },
  {
    rule: 'spec-asserts',
    path: 'apps/server/spec/integration/access-health.integration.ts',
    valid:
      "import { apiErrorSchema } from '@porcelain/contracts/shared';\nimport { expect } from 'vite-plus/test';\nimport { z } from 'zod';\nimport { worktreeNotFound } from '../kit/answers.ts';\nimport { test } from '../kit/server-test.ts';\nimport { record, text } from '../kit/session.ts';\n\nconst unknownChanges = () => ({ method: 'GET', path: `/api/worktrees/${'0'.repeat(32)}/changes` });\nconst health = () => ({ method: 'GET', path: '/api/health' });\n\ntest('the health route answers', async ({ session }) => {\n  const response = await session.send(health());\n  const body = record(response.body);\n  expect(response.body).toBeDefined();\n  expect(body.status).toBe('ok');\n});\n",
    invalid:
      "import { apiErrorSchema } from '@porcelain/contracts/shared';\nimport { expect } from 'vite-plus/test';\nimport { z } from 'zod';\nimport { worktreeNotFound } from '../kit/answers.ts';\nimport { test } from '../kit/server-test.ts';\nimport { record, text } from '../kit/session.ts';\n\nconst unknownChanges = () => ({ method: 'GET', path: `/api/worktrees/${'0'.repeat(32)}/changes` });\nconst health = () => ({ method: 'GET', path: '/api/health' });\n\ntest('the health route answers', async ({ session }) => {\n  const response = await session.send(health());\n  const body = record(response.body);\n  expect(response.body).toBeDefined();\n  expect(response.status).toBeGreaterThan(0);\n  expect(response).toBeInstanceOf(Object);\n  expect(body.status).toBeTruthy();\n  expect(() => apiErrorSchema.parse(body)).not.toThrow();\n});\n",
    errors: 1,
  },
  {
    rule: 'spec-asserts',
    path: 'apps/server/spec/integration/access-health.integration.ts',
    valid:
      "import { apiErrorSchema } from '@porcelain/contracts/shared';\nimport { expect } from 'vite-plus/test';\nimport { z } from 'zod';\nimport { worktreeNotFound } from '../kit/answers.ts';\nimport { test } from '../kit/server-test.ts';\nimport { record, text } from '../kit/session.ts';\n\nconst unknownChanges = () => ({ method: 'GET', path: `/api/worktrees/${'0'.repeat(32)}/changes` });\nconst health = () => ({ method: 'GET', path: '/api/health' });\n\ntest('the health route answers', async ({ session }) => {\n  const response = await session.send(health());\n  const body = record(response.body);\n  expect(body.error).toBeUndefined();\n  expect(Object.keys(body)).toEqual(['status', 'environmentId']);\n});\n",
    invalid:
      "import { apiErrorSchema } from '@porcelain/contracts/shared';\nimport { expect } from 'vite-plus/test';\nimport { z } from 'zod';\nimport { worktreeNotFound } from '../kit/answers.ts';\nimport { test } from '../kit/server-test.ts';\nimport { record, text } from '../kit/session.ts';\n\nconst unknownChanges = () => ({ method: 'GET', path: `/api/worktrees/${'0'.repeat(32)}/changes` });\nconst health = () => ({ method: 'GET', path: '/api/health' });\n\ntest('the health route answers', async ({ session }) => {\n  const response = await session.send(health());\n  const body = record(response.body);\n  expect(body.error).toBeUndefined();\n  expect(Object.keys(body.errors ?? {})).toEqual([]);\n  expect(text(body.status)).not.toHaveLength(0);\n  expect([]).toHaveLength(0);\n});\n",
    errors: 1,
  },
  {
    rule: 'spec-asserts',
    path: 'apps/server/spec/integration/access-health.integration.ts',
    valid:
      "import { apiErrorSchema } from '@porcelain/contracts/shared';\nimport { expect } from 'vite-plus/test';\nimport { z } from 'zod';\nimport { worktreeNotFound } from '../kit/answers.ts';\nimport { test } from '../kit/server-test.ts';\nimport { record, text } from '../kit/session.ts';\n\nconst unknownChanges = () => ({ method: 'GET', path: `/api/worktrees/${'0'.repeat(32)}/changes` });\nconst health = () => ({ method: 'GET', path: '/api/health' });\n\ntest('the health route answers', async ({ session }) => {\n  const response = await session.send(health());\n  const body = record(response.body);\n  const project = { name: 'App' };\n  expect(body.status).not.toBe(project.name);\n  expect(body.status).toBe('ok');\n});\n",
    invalid:
      "import { apiErrorSchema } from '@porcelain/contracts/shared';\nimport { expect } from 'vite-plus/test';\nimport { z } from 'zod';\nimport { worktreeNotFound } from '../kit/answers.ts';\nimport { test } from '../kit/server-test.ts';\nimport { record, text } from '../kit/session.ts';\n\nconst unknownChanges = () => ({ method: 'GET', path: `/api/worktrees/${'0'.repeat(32)}/changes` });\nconst health = () => ({ method: 'GET', path: '/api/health' });\n\ntest('the health route answers', async ({ session }) => {\n  const response = await session.send(health());\n  const body = record(response.body);\n  const project = { name: 'App' };\n  expect(project.name).toBe('App');\n});\n",
    errors: 1,
  },
  {
    rule: 'spec-asserts',
    path: 'packages/projects/src/rules/derive-project-name.spec.ts',
    valid:
      "it('names a project after its folder', () => {\n  expect(deriveProjectName(undefined, '/srv/app')).toBe('app');\n});\n",
    invalid:
      "it('names a project after its folder', () => {\n  expect(deriveProjectName(undefined, '/srv/app')).toBe(deriveProjectName(undefined, '/srv/app'));\n});\n",
    errors: 1,
  },
  {
    rule: 'spec-asserts',
    path: 'packages/projects/src/rules/derive-project-name.spec.ts',
    valid:
      "it('calls back with the derived name', () => {\n  const seen: string[] = [];\n  derive('/srv/app', (name) => seen.push(name));\n  expect(seen).toEqual(['app']);\n});\n",
    invalid:
      "it('calls back with the derived name', () => {\n  const notify = vi.fn();\n  derive('/srv/app', notify);\n  expect(notify).toHaveBeenCalled();\n});\n",
    errors: 1,
  },
  {
    rule: 'spec-asserts',
    path: 'apps/web/src/features/access/rules/remotes.spec.ts',
    valid: remoteLinkCases,
    invalid: `import { describe, expect, it } from 'vite-plus/test';
import { remoteLink } from './remotes.ts';

describe('remoteLink', () => {
  it.each(['', 'http://192.0.2.10:4738/pair#c=a'])('reads nothing from %j', (value) => {
    expect(remoteLink(value)).toBeUndefined();
  });
});
`,
    errors: 1,
  },
  {
    rule: 'spec-asserts',
    path: 'apps/web/src/features/access/rules/remotes.spec.ts',
    valid: remoteLinkCases,
    invalid: remoteLinkCases.replace(
      `    expect(remoteLink(value)).toBeUndefined();
  });
`,
      `    expect(remoteLink(value)).toBeUndefined();
    expect(remoteLink('http://192.0.2.10:4738/pair#c=b&e=env')).toEqual({
      address: 'http://192.0.2.10:4738',
      code: 'b',
      environmentId: 'env',
    });
  });
`,
    ),
    errors: 1,
  },
  {
    rule: 'spec-asserts',
    path: 'apps/web/src/features/access/rules/remotes.spec.ts',
    valid: remoteLinkCases.replace(
      `
  it.each(['', 'http://192.0.2.10:4738/pair#c=a'])('reads nothing from %j', (value) => {
    expect(remoteLink(value)).toBeUndefined();
  });
`,
      '',
    ),
    invalid: remoteLinkCases.replace(
      `  it.each(['', 'http://192.0.2.10:4738/pair#c=a'])('reads nothing from %j', (value) => {
    expect(remoteLink(value)).toBeUndefined();
`,
      `  it('reads the same link the same way again', () => {
    expect(remoteLink('http://192.0.2.10:4738/pair#c=a&e=env')).toEqual({
      ...remoteLink('http://192.0.2.10:4738/pair#c=a&e=env'),
    });
`,
    ),
    errors: 1,
  },
  {
    rule: 'spec-asserts',
    path: 'packages/client/src/shared/api/per-connection.spec.ts',
    valid: `import { describe, expect, it } from 'vite-plus/test';
import { perConnection } from './per-connection.ts';

describe('perConnection', () => {
  it('builds the API of a connection from its transport', () => {
    const api = perConnection((transport) => ({ transport }));
    const transport = () => Promise.resolve(Response.json({}));
    expect(api({ transport }).transport).toBe(transport);
  });

  it('shares one API across contexts for the same remote transport', () => {
    const api = perConnection((transport) => ({ transport }));
    const transport = () => Promise.resolve(Response.json({}));
    expect(api({ transport })).toBe(api({ transport }));
  });
});
`,
    invalid: `import { describe, expect, it } from 'vite-plus/test';
import { perConnection } from './per-connection.ts';

describe('perConnection', () => {
  it('shares one API across contexts for the same remote transport', () => {
    const api = perConnection((transport) => ({ transport }));
    const transport = () => Promise.resolve(Response.json({}));
    expect(api({ transport })).toBe(api({ transport }));
  });
});
`,
    errors: 1,
  },
  {
    rule: 'spec-asserts',
    path: 'packages/changes/src/rules/fingerprint-branch-file.spec.ts',
    valid: `import { describe, expect, it } from 'vite-plus/test';
import { fingerprintBranchFile } from './fingerprint-branch-file.ts';

describe('fingerprintBranchFile', () => {
  it('gives the same file the same fingerprint', () => {
    expect(fingerprintBranchFile(branchFile())).toBe(fingerprintBranchFile(branchFile()));
  });

  it('is a SHA-256 in hexadecimal', () => {
    expect(fingerprintBranchFile(branchFile())).toMatch(/^[0-9a-f]{64}$/);
  });
});
`,
    invalid: `import { describe, expect, it } from 'vite-plus/test';
import { fingerprintBranchFile } from './fingerprint-branch-file.ts';

describe('fingerprintBranchFile', () => {
  it('gives the same file the same fingerprint', () => {
    expect(fingerprintBranchFile(branchFile())).toBe(fingerprintBranchFile(branchFile()));
  });
});
`,
    errors: 1,
  },
  {
    rule: 'spec-asserts',
    path: 'packages/kernel/src/rules/absence.spec.ts',
    valid: `import { describe, expect, it } from 'vite-plus/test';

describe('absence spelled every way, beside what each subject produces', () => {
  it('names nothing when neither side has a path', () => {
    expect(trackedPath({})).toBe(undefined);
  });
  it('answers nothing for no entries', () => {
    expect(withoutGitDirectory([]).length).toBe(0);
  });
  it('reads no options from nothing', () => {
    expect(parseOptions('')).toEqual({});
  });
  it('holds no marks when nothing was reviewed', () => {
    expect(markSet([]).size).toBe(0);
  });
  it('labels a blank name with nothing', () => {
    expect(label('   ')).toBe('');
  });
  it('refuses a token of the other kind', () => {
    expect(accepts('pcd', token)).toBe(false);
  });
  it('finds no parent for the root', () => {
    expect(parentOf('/')).toBeNull();
  });
  it('confirms a sound draft', () => {
    expect(() => check(draft)).not.toThrow();
  });
  it('reads a list of remotes as a list', () => {
    expect(parseRemotes([remote])).toBeInstanceOf(Array);
  });

  it('names the new path of an added file', () => {
    expect(trackedPath({ newPath: 'a.md' })).toBe('a.md');
  });
  it('keeps every entry but the Git directory', () => {
    expect(withoutGitDirectory([{ name: '.git' }, { name: 'a' }])).toEqual([{ name: 'a' }]);
  });
  it('reads a flag', () => {
    expect(parseOptions('--all')).toEqual({ all: true });
  });
  it('holds a mark for each reviewed path', () => {
    expect([...markSet(['a.md'])]).toEqual(['a.md']);
  });
  it('trims a label', () => {
    expect(label(' Phone ')).toBe('Phone');
  });
  it('accepts a token of its own kind', () => {
    expect(accepts('pcp', token)).toBe(true);
  });
  it('finds the parent of a file', () => {
    expect(parentOf('/a/b')).toBe('/a');
  });
  it('refuses a draft with a duplicate step', () => {
    expect(() => check(duplicated)).toThrow(DuplicateStepError);
  });
  it('reads the remotes of a list', () => {
    expect(parseRemotes([remote])).toEqual([remote]);
  });
});
`,
    invalid: `import { describe, expect, it } from 'vite-plus/test';

describe('absence spelled every way, alone', () => {
  it('names nothing when neither side has a path', () => {
    expect(trackedPath({})).toBe(undefined);
  });
  it('answers nothing for no entries', () => {
    expect(withoutGitDirectory([]).length).toBe(0);
  });
  it('reads no options from nothing', () => {
    expect(parseOptions('')).toEqual({});
  });
  it('holds no marks when nothing was reviewed', () => {
    expect(markSet([]).size).toBe(0);
  });
  it('labels a blank name with nothing', () => {
    expect(label('   ')).toBe('');
  });
  it('refuses a token of the other kind', () => {
    expect(accepts('pcd', token)).toBe(false);
  });
  it('finds no parent for the root', () => {
    expect(parentOf('/')).toBeNull();
  });
  it('confirms a sound draft', () => {
    expect(() => check(draft)).not.toThrow();
  });
  it('reads a list of remotes as a list', () => {
    expect(parseRemotes([remote])).toBeInstanceOf(Array);
  });
});
`,
    errors: 9,
  },
  {
    rule: 'spec-asserts',
    path: 'apps/desktop/src/rules/content-security-policy.spec.ts',
    valid: `import { describe, expect, it } from 'vite-plus/test';
import { desktopContentSecurityPolicy } from './content-security-policy.ts';

describe('desktop content security policy', () => {
  it('frames only the app and its own blobs', () => {
    expect(
      desktopContentSecurityPolicy('built')
        .split('; ')
        .find((directive) => directive.startsWith('frame-src ')),
    ).toBe("frame-src 'self' blob:");
  });

  it('admits the inline script Vite injects only for the development web', () => {
    expect(desktopContentSecurityPolicy('development')).toBe(
      "default-src 'self'; script-src 'self' 'unsafe-inline'; frame-src 'self' blob:",
    );
  });
});
`,
    invalid: `import { describe, expect, it } from 'vite-plus/test';
import { desktopContentSecurityPolicy } from './content-security-policy.ts';

describe('desktop content security policy', () => {
  it('frames only the app and its own blobs', () => {
    expect(
      desktopContentSecurityPolicy('built')
        .split('; ')
        .find((directive) => directive.startsWith('frame-src ')),
    ).toBe("frame-src 'self' blob:");
  });
});
`,
    errors: 1,
  },
  {
    rule: 'spec-asserts',
    path: 'packages/git/src/actions/commands/commit-paths.spec.ts',
    valid: `import { describe, expect, it } from 'vite-plus/test';

describe('commitPaths', () => {
  it('commits the asked paths', async () => {
    expect(await commit(['a.txt'])).toMatchObject({ state: 'committed' });
  });

  it('leaves no lock behind when a hook rejects the commit', async () => {
    await commit(['b.txt']);
    expect(readdirSync(gitDirectory).filter((entry) => entry === 'index.lock')).toEqual([]);
  });
});
`,
    invalid: `import { describe, expect, it, vi } from 'vite-plus/test';

describe('commitPaths', () => {
  it('commits the asked paths', async () => {
    expect(await commit(['a.txt'])).toMatchObject({ state: 'committed' });
  });

  it('tells the hook about the commit', async () => {
    const notify = vi.fn();
    await commit(['b.txt'], notify);
    expect(notify).toHaveBeenCalled();
  });
});
`,
    errors: 1,
  },

  {
    rule: 'spec-no-mocking',
    path: 'packages/reviews/src/services/mark-comments-seen-service.spec.ts',
    valid: observedStoreState,
    invalid: `describe('MarkCommentsSeenService', () => {
  it('records the revision the reader saw', () => {
    expect(seen.seenThrough({ worktreeId })).toBe(2);
  });

  it('reads the clock once per mark', async () => {
    const { vi } = await import('vite-plus/test');
    const spy = vi.fn();
    spy();
    expect(spy.mock.calls.length).toBe(1);
  });
});
`,
    errors: 2,
  },
  {
    rule: 'spec-no-mocking',
    path: 'packages/reviews/src/services/mark-comments-seen-service.spec.ts',
    valid: observedStoreState,
    invalid: `describe('MarkCommentsSeenService', () => {
  it('records the revision the reader saw', () => {
    expect(seen.seenThrough({ worktreeId })).toBe(2);
  });

  it('saves the mark it answers', () => {
    const { service, seen } = setup();
    const saved = seen.save.bind(seen);
    service.execute({ worktreeId, throughRevision: 1 });
    expect(saved).toHaveBeenNthCalledWith(1, { worktreeId, seenThrough: 1 });
  });
});
`,
    errors: 1,
  },
  {
    rule: 'spec-no-skips',
    path: 'packages/files/src/rules/encode-base64.spec.ts',
    valid:
      "describe('encodeBase64', () => { it('encodes nothing as an empty string', () => { expect(encodeBase64(new Uint8Array(), 1)).toBe(''); }); });",
    invalid: `
describe.skip("encodeBase64 probe", () => {
  it("encodes nothing as an empty string", () => {
    expect(encodeBase64(new Uint8Array(), 1)).toBe("");
  });
});
`,
    errors: 1,
  },
  {
    rule: 'spec-one-case-per-behaviour',
    path: 'packages/files/src/rules/encode-base64.spec.ts',
    valid:
      "describe('encodeBase64', () => { it.each([1, 2])('encodes %s bytes', (size) => { expect(encodeBase64(new Uint8Array(size), 1)).not.toBe(''); }); });",
    invalid: `
describe("encodeBase64 probe", () => {
  it("encodes every size", () => {
    for (const size of [1, 2])
      expect(encodeBase64(new Uint8Array(size), 1)).not.toBe("");
  });
});
`,
    errors: 1,
  },
  {
    rule: 'static-imports',
    path: 'apps/server/src/runtime/delay.ts',
    valid:
      "export function probeLoad(): Promise<unknown> { return import('./delay.ts'); }",
    invalid: `
export function probeLoad(name: string): Promise<unknown> {
  return import(name);
}
`,
    errors: 1,
  },
  {
    rule: 'timers-in-runtime',
    path: 'apps/server/src/http/hooks/prevent-caching.ts',
    valid: "reply.header('Cache-Control', 'no-store');",
    invalid: `  reply.header('Cache-Control', 'no-store');
  await new Promise((resolve) => setTimeout(resolve, 0));`,
    errors: 1,
  },
  {
    rule: 'typed-evaluation',
    path: 'apps/desktop/spec/e2e/bridge.e2e.ts',
    valid: `const saved = await page.evaluate(() => porcelainDesktop.credentials.read());
await page.evaluate((value) => porcelainDesktop.credentials.write(value), saved);`,
    invalid: `const saved = await page.evaluate('window.porcelainDesktop.credentials.read()');
await page.evaluate(\`window.porcelainDesktop.credentials.write(\${JSON.stringify(saved)})\`);
await page.waitForFunction("document.querySelector('.dark') !== null");`,
    errors: 3,
  },
  {
    rule: 'typed-evaluation',
    path: 'apps/web/spec/kit/app.ts',
    valid:
      'export const theme = () => page.evaluateHandle(() => document.documentElement);',
    invalid: `export const theme = () => page.evaluateHandle('document.documentElement');`,
    errors: 1,
  },
  {
    rule: 'use-case-computes',
    path: 'apps/server/src/use-cases/projects/find-worktree-by-path.ts',
    valid:
      "import { Effect } from 'effect';\nexport class FindWorktreeByPathUseCase { execute(input: FindWorktreeInput) { return this.findWorktree.execute(input); } }",
    invalid:
      "import { NoWorktreeAtPathError } from '@porcelain/projects/errors';\n\n    export async function fixture(input: Input, environmentId: string) { if (input.path === '') return Promise.reject(new NoWorktreeAtPathError());\n    await this.refreshInventory.execute(context); }",
    errors: 2,
  },
  {
    rule: 'use-case-computes',
    path: 'apps/server/src/use-cases/changes/read-change-lines.ts',
    valid: fixtureReadChangeLinesUseCaseComputes,
    invalid: fixtureReadChangeLinesUseCaseComputes
      .replace(
        `    return this.readChangeLines.execute({ path, from, to, at, text });
`,
        `    if (from > to) throw new InvalidLineRangeError();
    return this.readChangeLines.execute({ path, from, to, at, text });
`,
      )
      .replace(
        `import type { ReadChangeLinesService } from '@porcelain/changes/services';
`,
        `import { InvalidLineRangeError } from '@porcelain/kernel/errors';
import type { ReadChangeLinesService } from '@porcelain/changes/services';
`,
      ),
    errors: 2,
  },
  ...[
    {
      invalid:
        "import {\n  readHealthResponseSchema,\n  type ReadHealthResponse,\n} from '@porcelain/contracts/access';\n    export async function fixture(input: Input, environmentId: string) { const check = readHealthResponseSchema.parse;\n    return check({ status: 'ok', environmentId }); }",
      errors: 1,
    },
    {
      invalid:
        "import {\n  readHealthResponseSchema,\n  type ReadHealthResponse,\n} from '@porcelain/contracts/access';\n    export async function fixture(input: Input, environmentId: string) { const { parse: check } = readHealthResponseSchema;\n    return check({ status: 'ok', environmentId }); }",
      errors: 1,
    },
    {
      invalid:
        "import {\n  readHealthResponseSchema,\n  type ReadHealthResponse,\n} from '@porcelain/contracts/access';\n    export async function fixture(input: Input, environmentId: string) { const decoded = readHealthResponseSchema.safeDecode({ status: 'ok', environmentId });\n    return decoded.success ? decoded.data : { status: 'ok', environmentId }; }",
      errors: 1,
    },
  ].map(({ invalid, errors }) => ({
    rule: 'use-case-imports',
    path: 'apps/server/src/use-cases/access/read-health.ts',
    valid:
      "import { Effect } from 'effect';\nimport type { MissingEnvironmentIdentityError } from '@porcelain/access/errors';\nimport type { ReadEnvironmentService } from '@porcelain/access/services';\nimport type { ReadHealthResponse } from '@porcelain/contracts/access';\nimport type { LaneKeys } from '../../runtime/lane-keys.ts';\nimport type { Lanes } from '../../runtime/lanes.ts';\n\nexport class ReadHealthUseCase {\n  private readonly readEnvironment: ReadEnvironmentService;\n  private readonly lanes: Lanes;\n  private readonly laneKeys: LaneKeys;\n\n  constructor(\n    readEnvironment: ReadEnvironmentService,\n    lanes: Lanes,\n    laneKeys: LaneKeys,\n  ) {\n    this.readEnvironment = readEnvironment;\n    this.lanes = lanes;\n    this.laneKeys = laneKeys;\n  }\n\n  execute(): Effect.Effect<\n    ReadHealthResponse,\n    MissingEnvironmentIdentityError\n  > {\n    return Effect.gen({ self: this }, function* () {\n      return yield* this.lanes.run(this.laneKeys.access(), 'read', () =>\n        Effect.gen({ self: this }, function* () {\n          const { environmentId } = yield* this.readEnvironment.execute();\n          return { status: 'ok' as const, environmentId };\n        }),\n      );\n    });\n  }\n}\n",
    invalid,
    errors,
  })),

  {
    rule: 'web-api-owns-request',
    path: 'apps/web/src/features/access/queries/probe-query.ts',
    valid:
      "import {pairingApi} from '../api'; export const pairingQuery = () => pairingApi.read();",
    invalid: `import { HttpApiClient } from 'effect/http-api';

export const probeRequest = HttpApiClient;
`,
    errors: 1,
  },
  {
    rule: 'web-api-owns-request',
    path: 'apps/web/src/features/access/commands/pairing.ts',
    valid: "import { RequestError } from '@porcelain/client/transport';",
    invalid: "import { HttpApiClient as read } from 'effect/http-api';",
    errors: 1,
  },
  {
    rule: 'web-api-owns-request',
    path: 'apps/mobile/src/features/access/views/access-screen.tsx',
    valid:
      "import {useEnvironments} from '@porcelain/client/access'; export const Screen = () => <Text>{useEnvironments().length}</Text>;",
    invalid: "import * as client from 'effect/http-api';",
    errors: 1,
  },
  {
    rule: 'spec-no-mocking',
    path: 'apps/web/spec/integration/probe.test.tsx',
    valid:
      "import {expect} from 'vite-plus/test'; expect.element(workspace.getByRole('region')).toBeVisible();",
    invalid: `import { vi } from 'vite-plus/test';

vi.fn();
`,
    errors: 2,
  },
  {
    rule: 'spec-no-skips',
    path: 'apps/web/spec/integration/probe.test.tsx',
    valid:
      "import {test} from 'vite-plus/test'; test('opens the workspace', () => undefined);",
    invalid: `import { test } from 'vite-plus/test';

test.skip('probe', () => undefined);
`,
    errors: 1,
  },
  {
    rule: 'spec-no-skips',
    path: 'apps/web/spec/integration/probe.test.tsx',
    valid:
      "import {expect} from 'vite-plus/test'; import {test} from './fixtures.tsx'; test('the workspace opens after pairing', async ({workspace}) => { await expect.element(workspace.getByRole('region', {name: 'Review content'})).toBeVisible(); });",
    invalid: `import { expect } from 'vite-plus/test';
import { test } from './fixtures.tsx';

test('the workspace opens after pairing', { retry: 2 }, async ({ workspace }) => {
  await expect.element(workspace.getByRole('region', { name: 'Review content' })).toBeVisible();
});
`,
    errors: 1,
  },

  {
    rule: 'web-dialogs-from-ui',
    path: 'apps/web/src/app/settings-page.tsx',
    valid: `import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

export function SettingsDialog({ open }: { open: boolean }) {
  return (
    <Dialog open={open}>
      <DialogContent>
        <DialogTitle>Settings</DialogTitle>
      </DialogContent>
    </Dialog>
  );
}
`,
    invalid: `export function SettingsPage() {
  return (
    <div role="dialog" aria-modal="true" aria-label="Settings">
      <h1>Settings</h1>
    </div>
  );
}
`,
    errors: 1,
  },
  {
    rule: 'web-dialogs-from-ui',
    path: 'apps/web/src/features/access/views/probe-view.tsx',
    valid:
      "import {AlertDialog} from '@/components/ui/alert-dialog'; export function ProbeView() { return <AlertDialog>Remove?</AlertDialog>; }",
    invalid: `export function ProbeView() {
  return <section role={'alertdialog'}>Remove?</section>;
}
`,
    errors: 1,
  },
  {
    rule: 'web-keys-through-hotkeys',
    path: 'apps/web/src/app/settings-page.tsx',
    valid: `import { useHotkey } from '@tanstack/react-hotkeys';
import { SHORTCUTS } from '@/shared/workspace/shortcuts';

export function SettingsPage({ onLeave }: { onLeave: () => void }) {
  useHotkey(SHORTCUTS.toggleSidebar, onLeave);
  return <h1>Settings</h1>;
}
`,
    invalid: `import { useEffect } from 'react';

export function SettingsPage({ onLeave }: { onLeave: () => void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onLeave();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onLeave]);
  return <h1>Settings</h1>;
}
`,
    errors: 1,
  },
  {
    rule: 'web-navigation-through-router',
    path: 'apps/web/src/app/settings-page.tsx',
    valid: `import { useCanGoBack, useRouter } from '@tanstack/react-router';

export function useLeave() {
  const router = useRouter();
  const canGoBack = useCanGoBack();
  return () => {
    if (canGoBack) router.history.back();
  };
}
`,
    invalid: `export function leave() {
  if (window.history.length > 1) window.history.back();
}
`,
    errors: 2,
  },

  {
    rule: 'spec-no-mocking',
    path: 'apps/web/spec/e2e/probe.e2e.ts',
    valid: `import { expect, test } from './fixtures.ts';

test('the workspace opens after pairing', async ({ pairedPage }) => {
  await expect(pairedPage.getByRole('region', { name: 'Review content', exact: true })).toBeVisible();
});
`,
    invalid: `import { expect, test } from './fixtures.ts';

test('the inventory read fails', async ({ pairedPage }) => {
  await pairedPage.route('**/api/inventory', (route) => route.fulfill({ status: 503 }));
  await expect(pairedPage.getByRole('region', { name: 'Review content', exact: true })).toBeVisible();
});
`,
    errors: 1,
  },
  {
    rule: 'spec-no-skips',
    path: 'apps/web/spec/e2e/probe.e2e.ts',
    valid:
      "import {expect, test} from './fixtures.ts'; test('the workspace opens after pairing', async ({pairedPage}) => { await expect(pairedPage.getByRole('region', {name: 'Review content', exact: true})).toBeVisible(); });",
    invalid: `import { expect, test } from './fixtures.ts';

test.fixme('the workspace opens after pairing', async ({ pairedPage }) => {
  await expect(pairedPage.getByRole('region', { name: 'Review content', exact: true })).toBeVisible();
});
`,
    errors: 1,
  },
  {
    rule: 'web-journey-imports',
    path: 'apps/web/spec/e2e/probe.e2e.ts',
    valid:
      "import {expect, test} from './fixtures.ts'; test('the workspace opens after pairing', async ({pairedPage}) => { await expect(pairedPage.getByRole('region', {name: 'Review content', exact: true})).toBeVisible(); });",
    invalid: `import { expect, test } from '@playwright/test';

test('the workspace opens after pairing', async ({ page }) => {
  await expect(page.getByRole('region', { name: 'Review content', exact: true })).toBeVisible();
});
`,
    errors: 1,
  },
  {
    rule: 'web-journey-retrying-assertions',
    path: 'apps/web/spec/e2e/probe.e2e.ts',
    valid: `import { expect, test } from './fixtures.ts';

test('a renamed project keeps its new name on the server', async ({ pairedPage, server }) => {
  await expect(pairedPage.getByRole('button', { name: 'Rename', exact: true })).toBeEnabled();
  await expect.poll(async () => (await server.project()).name).toBe('Renamed');
});
`,
    invalid: `import { expect, test } from './fixtures.ts';

test('a renamed project keeps its new name on the server', async ({ pairedPage, server }) => {
  await pairedPage.getByRole('button', { name: 'Rename', exact: true }).click();
  expect((await server.project()).name).toBe('Renamed');
});
`,
    errors: 1,
  },
  {
    rule: 'web-journey-asserts',
    path: 'apps/web/spec/e2e/probe.e2e.ts',
    valid:
      "import {expect, test} from './fixtures.ts'; test('opening the commit dialog shows its form', async ({pairedPage}) => { await pairedPage.getByRole('button', {name: 'Commit', exact: true}).click(); await expect(pairedPage.getByRole('dialog')).toBeVisible(); });",
    invalid: `import { test } from './fixtures.ts';

test('opening the commit dialog shows its form', async ({ pairedPage }) => {
  await pairedPage.getByRole('button', { name: 'Commit', exact: true }).click();
});
`,
    errors: 1,
  },
  {
    rule: 'web-journey-asserts',
    path: 'apps/web/spec/integration/probe.test.tsx',
    valid:
      "import {expect} from 'vite-plus/test'; import {test} from './fixtures.tsx'; test('opening the commit dialog shows its form', async ({workspace}) => { await workspace.getByRole('button', {name: 'Commit', exact: true}).click(); await expect.element(workspace.getByRole('dialog')).toBeVisible(); });",
    invalid: `import { test } from './fixtures.tsx';

test('opening the commit dialog shows its form', async ({ workspace }) => {
  await workspace.getByRole('button', { name: 'Commit', exact: true }).click();
});
`,
    errors: 1,
  },
  {
    rule: 'web-journey-imports',
    path: 'apps/web/spec/integration/probe.test.tsx',
    valid:
      "import {expect} from 'vite-plus/test'; import {test} from './fixtures.tsx'; test('the server keeps its health status', async ({server}) => { await expect.poll(async () => (await server.health()).status).toBe('ok'); });",
    invalid: `import { expect } from 'vite-plus/test';
import { isContentChangedError } from '../../src/features/review/queries/review';
import { test } from './fixtures.tsx';

test('a conflict is recognised by the review client', async ({ server }) => {
  await expect.poll(async () => isContentChangedError(await server.health())).toBe(false);
});
`,
    errors: 1,
  },
  {
    rule: 'web-journey-locators',
    path: 'apps/web/spec/integration/probe.test.tsx',
    valid:
      "import {expect} from 'vite-plus/test'; import {test} from './fixtures.tsx'; test('the workspace names its review region', async ({workspace}) => { await expect.element(workspace.getByRole('region', {name: 'Review content', exact: true})).toBeVisible(); });",
    invalid: `import { expect } from 'vite-plus/test';
import { test } from './fixtures.tsx';

test('the workspace names its review region', async ({ workspace }) => {
  const region = workspace.getByRole('region', { name: 'Review content', exact: true }).element();
  await expect.element(region).toBeVisible();
});
`,
    errors: 1,
  },
  {
    rule: 'web-journey-locators',
    path: 'apps/web/spec/integration/probe.test.tsx',
    valid:
      "import {expect} from 'vite-plus/test'; import {test} from './fixtures.tsx'; test('the workspace offers a commit button', async ({workspace}) => { await expect.element(workspace.getByRole('button', {name: 'Commit', exact: true})).toBeVisible(); });",
    invalid: `import { expect } from 'vite-plus/test';
import { test } from './fixtures.tsx';

test('the workspace offers a commit button', async ({ workspace }) => {
  await expect.element(workspace.getByTestId('commit-button')).toBeVisible();
});
`,
    errors: 1,
  },
  {
    rule: 'web-journey-locators',
    path: 'apps/web/spec/integration/probe.test.tsx',
    valid: `import { expect } from 'vite-plus/test';
import { test } from './fixtures.tsx';

test('marking a file reviewed presses its toggle', async ({ workspace }) => {
  await workspace.getByRole('button', { name: 'Mark notes.md as reviewed', exact: true }).click();
  await expect.element(workspace.getByRole('button', { name: /^Reviewed$/ })).toBeVisible();
  await expect.element(workspace.getByText('Reviewed', { exact: true })).toBeVisible();
  await expect.element(workspace.getByLabelText(new RegExp('^Comment'))).toBeVisible();
});
`,
    invalid: `import { expect } from 'vite-plus/test';
import { test } from './fixtures.tsx';

test('marking a file reviewed presses its toggle', async ({ workspace }) => {
  await workspace.getByRole('button', { name: 'Mark notes.md as reviewed' }).click();
  await expect.element(workspace.getByText('Reviewed')).toBeVisible();
  await expect.element(workspace.getByLabelText('Comment', { exact: false })).toBeVisible();
});
`,
    errors: 3,
  },
  {
    rule: 'web-journey-no-waits',
    path: 'apps/web/spec/integration/probe.test.tsx',
    valid:
      "import {expect} from 'vite-plus/test'; import {test} from './fixtures.tsx'; test('the commit dialog opens after a click', async ({workspace}) => { await workspace.getByRole('button', {name: 'Commit', exact: true}).click(); await expect.element(workspace.getByRole('dialog')).toBeVisible(); });",
    invalid: `import { expect } from 'vite-plus/test';
import { test } from './fixtures.tsx';

test('the commit dialog opens after a click', async ({ workspace }) => {
  await workspace.getByRole('button', { name: 'Commit', exact: true }).click();
  await new Promise((done) => setTimeout(done, 500));
  await expect.element(workspace.getByRole('dialog')).toBeVisible();
});
`,
    errors: 1,
  },
  {
    rule: 'web-journey-retrying-assertions',
    path: 'apps/web/spec/integration/probe.test.tsx',
    valid:
      "import {expect} from 'vite-plus/test'; import {test} from './fixtures.tsx'; test('a renamed project keeps its name on the server', async ({server}) => { await expect.poll(async () => (await server.project()).name).toBe('Renamed'); });",
    invalid: `import { expect } from 'vite-plus/test';
import { test } from './fixtures.tsx';

test('a renamed project keeps its new name on the server', async ({ workspace, server }) => {
  await workspace.getByRole('button', { name: 'Rename', exact: true }).click();
  expect((await server.project()).name).toBe('Renamed');
});
`,
    errors: 1,
  },
  {
    rule: 'web-journey-through-kit',
    path: 'apps/web/spec/integration/probe.test.tsx',
    valid:
      'export async function probeFocus(locator: {click(): Promise<void>}) { await locator.click(); }',
    invalid: `import { expect } from 'vite-plus/test';
import { test } from './fixtures.tsx';

test('the paired browser can read its inventory', async ({ workspace }) => {
  await expect.element(workspace.getByRole('region', { name: 'Review content' })).toBeVisible();
  await expect.poll(async () => (await fetch('/api/inventory')).status).toBe(200);
});
`,
    errors: 2,
  },
  {
    rule: 'web-no-action-hooks',
    path: 'apps/web/src/features/access/views/probe-view.tsx',
    valid:
      "import {usePairingCommand} from '../commands/pairing'; export const ProbeView = () => <button onClick={usePairingCommand().mutate}>Pair</button>;",
    invalid: `import { useOptimistic } from 'react';

export function ProbeView() {
  const [value] = useOptimistic('probe');
  return <p>{value}</p>;
}
`,
    errors: 1,
  },
  {
    rule: 'web-no-context',
    path: 'apps/web/src/shared/probe-context.ts',
    valid:
      "import {accessStore} from '../features/access/store'; export const read = () => accessStore.getState();",
    invalid: `import { createContext } from 'react';

export const ProbeContext = createContext('');
`,
    errors: 1,
  },
  ...[
    'apps/web/src/features/files/views/file-editor.tsx',
    'apps/web/src/features/access/queries/probe-query.ts',
  ].map((path) => ({
    rule: 'web-no-empty-catch',
    path,
    valid:
      'export function read(run: () => void) { try { run(); } catch(error) { throw error; } }',
    invalid:
      'export function read(run: () => void) { try { run(); } catch {} }',
    errors: 1,
  })),
  ...[
    'apps/web/src/features/files/adapters/tree.tsx',
    'apps/desktop/src/main/window.ts',
    'apps/mobile/src/components/ui/probe.tsx',
    'packages/client/src/features/files/store.ts',
  ].flatMap((path) => [
    {
      rule: 'react-no-effects-or-refs',
      path,
      valid:
        "import { useState } from 'react'; import { useAtomMount } from '@effect/atom-react'; export function Probe() { const [open] = useState(false); useAtomMount(resource); return open; }",
      invalid:
        "import { useEffect, useLayoutEffect as layout, useRef } from 'react'; useEffect(subscribe, []); layout(measure, []); useRef(null);",
      errors: 3,
    },
    {
      rule: 'react-no-effects-or-refs',
      path,
      valid:
        "import * as React from 'react'; export const read = () => React.useState(false);",
      invalid:
        "import * as React from 'react'; React.useEffect(subscribe, []); React.useLayoutEffect(measure, []); React.useRef(null);",
      errors: 3,
    },
    {
      rule: 'react-no-effects-or-refs',
      path,
      valid:
        'export const attach = (element) => { const widget = createWidget(element); return () => widget.dispose(); };',
      invalid:
        "import React from 'react'; React.useEffect(subscribe, []); React.useLayoutEffect(measure, []); React.useRef(null);",
      errors: 3,
    },
  ]),
  {
    rule: 'react-no-effects-or-refs',
    path: 'apps/web/src/features/files/views/probe-view.tsx',
    validPath: 'apps/web/src/components/ui/custom.tsx',
    valid:
      "import * as React from 'react'; React.useEffect(subscribe, []); React.useRef(null);",
    invalid: "import { useEffect } from 'react'; useEffect(subscribe, []);",
    errors: 1,
  },
  {
    rule: 'web-no-manual-memo',
    path: 'apps/web/src/features/access/views/probe-view.tsx',
    valid:
      'export function ProbeView(props: {label: string}) { return <p>{props.label.trim()}</p>; }',
    invalid: `import { useMemo } from 'react';

export function ProbeView(props: { label: string }) {
  const label = useMemo(() => props.label.trim(), [props.label]);
  return <p>{label}</p>;
}
`,
    errors: 1,
  },
  {
    rule: 'web-no-module-mutable-binding',
    path: 'apps/web/src/features/access/rules/probe-rule.ts',
    valid:
      'export function nextGeneration(generation: number) { return generation + 1; }',
    invalid: `let generation = 0;
export function nextGeneration() { return ++generation; }
`,
    errors: 1,
  },
  {
    rule: 'web-overlays-own-handles',
    path: 'apps/web/src/features/access/views/probe-view.tsx',
    valid:
      "import {pairingOverlay} from '../overlays'; export const openPairing = () => pairingOverlay.open();",
    invalid: `import { createDialogController } from '@/components/ui/dialog';

export const probeController = createDialogController();
`,
    errors: 1,
  },
  {
    rule: 'render-library-owner',
    path: 'apps/web/src/features/files/views/probe-view.tsx',
    valid: "import { FileDiff } from '@pierre/diffs/react';",
    invalid: "import Markdown from 'react-markdown';",
    errors: 1,
  },
  {
    rule: 'render-library-owner',
    path: 'apps/desktop/src/renderer/probe-view.tsx',
    valid: "import { parseMarkdown } from '@tanstack/markdown/parser';",
    invalid: "export { Prism } from 'react-syntax-highlighter';",
    errors: 1,
  },
  {
    rule: 'render-library-owner',
    path: 'apps/mobile/src/features/documents/views/probe-view.tsx',
    valid:
      "import { getFiletypeFromFileName } from '@pierre/diffs/utils/getFiletypeFromFileName';",
    invalid: "import { FileTree } from '@pierre/trees';",
    errors: 1,
  },
  {
    rule: 'render-library-owner',
    path: 'apps/mobile/src/shared/rules/probe.ts',
    valid: "import { createHighlighterCore } from 'shiki/core';",
    invalid: "export const load = () => import('highlight.js');",
    errors: 1,
  },
  {
    rule: 'web-ui-library-owner',
    path: 'apps/web/src/features/files/views/probe-view.tsx',
    valid: "import { Dialog } from '@/components/ui/dialog';",
    invalid: "import { Command } from 'cmdk';",
    errors: 1,
  },
  {
    rule: 'web-ui-library-owner',
    path: 'apps/web/src/features/files/views/probe-view.tsx',
    valid: "import { DropdownMenu } from '@/components/ui/dropdown-menu';",
    invalid: "import { Menu } from '@ui-sdk/react/menu';",
    errors: 1,
  },
  {
    rule: 'web-ui-library-owner',
    path: 'apps/desktop/src/renderer/probe-view.tsx',
    valid: "import { Tooltip } from '@/components/ui/tooltip';",
    invalid: "export { Menu } from '@base-ui-components/react/menu';",
    errors: 1,
  },
  {
    rule: 'web-ui-library-owner',
    path: 'apps/web/src/components/ui/probe.tsx',
    valid: "import { Menu } from '@ui-sdk/react/menu';",
    invalid: "import { Dialog } from '@base-ui/react/dialog';",
    errors: 1,
  },
  {
    rule: 'web-ui-library-owner',
    path: 'apps/web/src/features/files/views/probe-view.tsx',
    valid: "import { Dialog } from '@/components/ui/dialog';",
    invalid: "import { Dialog } from '@base-ui/react';",
    errors: 1,
  },
  {
    rule: 'web-ui-library-owner',
    path: 'apps/web/src/features/files/views/probe-view.ts',
    valid:
      "export type ProbeProps = import('@/components/ui/button').ButtonProps;",
    invalid:
      "export type ProbeProps = import('@base-ui/react/button').Button.Props;",
    errors: 1,
  },
  {
    rule: 'web-ui-library-owner',
    path: 'apps/web/src/features/files/views/probe-view.tsx',
    valid: "export const probeDialog = () => import('@/components/ui/dialog');",
    invalid: "export const probeDialog = () => import('@ui-sdk/react/dialog');",
    errors: 1,
  },
  {
    rule: 'web-ui-library-owner',
    path: 'apps/web/src/features/files/views/probe-view.tsx',
    valid:
      "export const probeMenu = () => import('@/components/ui/dropdown-menu');",
    invalid: "export const probeMenu = () => import('@base-ui/react/menu');",
    errors: 1,
  },
  {
    rule: 'web-ui-library-owner',
    path: 'apps/web/src/features/files/views/probe-view.tsx',
    valid: 'export const probeDialog = () => import(`@/components/ui/dialog`);',
    invalid: 'export const probeDialog = () => import(`@ui-sdk/react/dialog`);',
    errors: 1,
  },
  {
    rule: 'web-ui-library-owner',
    path: 'apps/web/src/components/ui/probe.tsx',
    valid: "import { Button } from '@ui-sdk/react/button';",
    invalid: "import { Button } from '@base-ui/react/button';",
    errors: 1,
  },
  {
    rule: 'web-ui-library-owner',
    path: 'apps/web/src/components/ui/probe.tsx',
    valid: "import { mergeProps } from '@ui-sdk/react/primitive';",
    invalid: "import { useRender } from '@base-ui/react/use-render';",
    errors: 1,
  },

  ...[
    "import { useState } from 'react'; export const probeHook = useState;",
    'export const probeWidth = () => window.innerWidth;',
  ].map((invalid) => ({
    rule: 'web-rules-are-pure',
    path: 'apps/web/src/features/access/rules/probe-rule.ts',
    valid: 'export const label = (value: string) => value.trim();',
    invalid,
    errors: 1,
  })),
  {
    rule: 'web-shadcn-wrapper',
    path: 'apps/web/src/features/access/views/probe-view.tsx',
    valid:
      "import {Button} from '@/components/ui/button'; export function SaveControl(props: {onSave(): void}) { return <Button onClick={props.onSave}>Save</Button>; }",
    invalid: `import type { ComponentProps } from 'react';

export function SaveControl(props: ComponentProps<'button'>) {
  return <button {...props} />;
}
`,
    errors: 1,
  },
  {
    rule: 'web-store-owns-storage',
    path: 'apps/web/src/features/access/queries/probe-query.ts',
    valid:
      "import {accessStore} from '../store'; export function probeSaved() { return accessStore.getState().saved; }",
    invalid: `export function probeSaved() {
  return localStorage.getItem('probe');
}
`,
    errors: 1,
  },
  {
    rule: 'web-timers-in-commands-and-store',
    path: 'apps/web/src/features/access/views/probe-view.tsx',
    valid: 'export function probeLater(done: () => void) { done(); }',
    invalid: `export function probeLater(done: () => void) {
  setTimeout(done);
}
`,
    errors: 1,
  },
  {
    rule: 'web-transport-owner',
    path: 'apps/web/src/features/access/api.ts',
    valid:
      "import {requestJson} from '@/shared/api/request'; export function probeRead() { return requestJson('/api/probe'); }",
    invalid: `
export function probeRead() {
  return fetch('/api/probe');
}
`,
    errors: 1,
  },
  {
    rule: 'web-transport-owner',
    path: 'apps/web/src/features/access/live.ts',
    valid:
      "import {connectLive} from '@/shared/live'; export function probeListen() { return connectLive('/api/live'); }",
    invalid: `export function probeListen() {
  return new WebSocket('/api/live');
}
`,
    errors: 1,
  },
  {
    rule: 'web-views-no-await',
    path: 'apps/web/src/features/access/views/probe-view.tsx',
    valid: 'export function probeSave(save: () => void) { save(); }',
    invalid: `export async function probeSave(save: () => Promise<void>) {
  await save();
}
`,
    errors: 1,
  },

  {
    rule: 'web-views-no-contracts',
    path: 'apps/web/src/features/access/views/probe-view.tsx',
    valid: 'export type ProbePrincipal = {name: string};',
    invalid: `import type { Principal } from '@porcelain/contracts/access';

export type ProbePrincipal = Principal;
`,
    errors: 1,
  },
  {
    rule: 'web-views-no-direct-data',
    path: 'apps/web/src/features/access/views/probe-view.tsx',
    valid:
      "import {useAccess} from '../queries/access'; export const ProbeView = () => <p>{useAccess().name}</p>;",
    invalid: `import { queryClient } from '@/shared/query/client';

export const probeClient = queryClient;
`,
    errors: 1,
  },
  {
    rule: 'web-views-no-direct-data',
    path: 'apps/web/src/features/access/views/probe-view.tsx',
    valid:
      'export const ProbeView = (props: {search: string}) => <p>{props.search}</p>;',
    invalid: `import { useSearch } from '@tanstack/react-router';

export const probeSearch = useSearch;
`,
    errors: 1,
  },
  ...[
    {
      invalid: `export function probeSave(save: () => Promise<void>) {
  void save().catch(() => undefined);
}
`,
      errors: 1,
    },
    {
      invalid: `export function probeSave(save: () => Promise<void>) {
  void save()['then'](() => undefined);
}
`,
      errors: 1,
    },
    {
      invalid: `export function probeSave(save: () => Promise<void>) {
  void save().finally(() => undefined);
}
`,
      errors: 1,
    },
    {
      invalid: `export function probeSave(save: () => Promise<void>) {
  void save().then(() => undefined);
}
`,
      errors: 1,
    },
  ].map(({ invalid, errors }) => ({
    rule: 'web-views-no-promise-chains',
    path: 'apps/web/src/features/access/views/probe-view.tsx',
    valid: 'export function probeSave(save: () => void) { save(); }',
    invalid,
    errors,
  })),

  {
    rule: 'web-views-no-transport',
    path: 'apps/web/src/features/access/views/probe-view.tsx',
    valid:
      "import {usePairing} from '../queries/pairing'; export const ProbeView = () => <p>{usePairing().state}</p>;",
    invalid: `import { createPairingLive } from '../api/pairing-live';

export const probeLive = createPairingLive;
`,
    errors: 1,
  },
  {
    rule: 'web-views-no-try',
    path: 'apps/web/src/features/access/views/probe-view.tsx',
    valid: 'export function probeGuard(run: () => void) { run(); }',
    invalid: `export function probeGuard(run: () => void, done: () => void) {
  try {
    run();
  } finally {
    done();
  }
}
`,
    errors: 1,
  },
];

const duplicateFixtureSource = `export function matchPaths(paths: readonly string[], query: string) {
  const needle = query.trim().toLowerCase();
  const found = paths.filter((path) => path.toLowerCase().includes(needle));
  const ranked = found.toSorted((left, right) => left.length - right.length);
  const shown = ranked.slice(0, 20).map((path) => ({ path, name: path.split('/').at(-1) ?? path }));
  return { needle, shown, more: ranked.length > shown.length };
}`;

const featureFolders = Object.fromEntries(
  ['web', 'desktop', 'mobile'].map((surface) => [
    surface,
    `.agents/skills/${surface}-verify/features`,
  ]),
);
function featureMap(page, changes = '') {
  return `---
${page}
selectors: [Review]
tests: [spec/feature.test.ts]
api: [GET /api/session]
${changes}
---
Free-form instructions with no required headings.
`;
}
const webMap = 'Free-form instructions with no required headings.\n';
const webFeature = {
  tests: ['spec/feature.test.ts'],
  api: ['GET /api/session'],
};
function webIndex(pages = { '/': { 'app.fixture': webFeature } }) {
  return `export const features = ${JSON.stringify(pages)} as const;\n`;
}
const featureMapFiles = {
  'apps/web/features.ts': webIndex(),
  'apps/mobile/src/app/(tabs)/_layout.tsx': 'export default Layout;',
  'apps/mobile/src/app/(tabs)/index.tsx': '<Button>Review</Button>',
  'apps/desktop/src/window.ts': 'export const title = "Review";',
  'spec/feature.test.ts': 'export {};',
  [`${featureFolders.web}/app.fixture.md`]: webMap,
  [`${featureFolders.desktop}/app.fixture.md`]: featureMap('shell: desktop'),
  [`${featureFolders.mobile}/app.fixture.md`]: featureMap('screen: /'),
  ...Object.fromEntries(
    Object.values(featureFolders).map((folder) => [
      `${folder}/README.md`,
      `[Fixture](app.fixture.md)${folder === featureFolders.desktop ? ' (desktop)' : ''}`,
    ]),
  ),
};
function featureMapCase(rule, invalid, errors, options = {}) {
  return {
    rule: `feature-map-${rule}`,
    files: featureMapFiles,
    valid: {},
    invalid,
    errors,
    ...options,
  };
}
const agentTextFiles = {
  'package.json': JSON.stringify({ scripts: { 'check:local': 'true' } }),
  'apps/server/src/cli/command-tree.ts': 'export {};',
  'AGENTS.md': '# Fixture\n\nRun `pnpm check:local`.\n',
  '.agents/skills/web-verify/SKILL.md':
    '---\nname: web-verify\ndescription: Drive the web app.\n---\n\n# Web\n',
};
function agentTextCase(rule, invalid, errors) {
  return {
    rule: `agent-text-${rule}`,
    files: agentTextFiles,
    valid: {},
    invalid,
    errors,
  };
}
const agentTextCases = [
  agentTextCase(
    'root-budget',
    { 'AGENTS.md': `# Fixture\n\n${'Judgment. '.repeat(1000)}\n` },
    ['over the 6500-byte budget'],
  ),
  agentTextCase(
    'missing-script',
    { 'AGENTS.md': '# Fixture\n\nRun `pnpm check:everything`.\n' },
    ['names no root package.json script'],
  ),
  agentTextCase(
    'moved-path',
    {
      'AGENTS.md':
        '# Fixture\n\nDeclare commands in `apps/server/src/cli/commands.ts`.\n',
    },
    ['names a repository path that does not exist'],
  ),
  agentTextCase(
    'dead-link',
    {
      '.agents/skills/web-verify/SKILL.md':
        '---\nname: web-verify\ndescription: Drive the web app.\n---\n\n[Map](features/README.md)\n',
    },
    ['targets a missing file'],
  ),
  agentTextCase(
    'skill-name',
    {
      '.agents/skills/web-verify/SKILL.md':
        '---\nname: browser-verify\ndescription: Drive the web app.\n---\n\n# Web\n',
    },
    ['but its folder is "web-verify"'],
  ),
  agentTextCase(
    'skill-description',
    {
      '.agents/skills/web-verify/SKILL.md':
        '---\nname: web-verify\n---\n\n# Web\n',
    },
    ['holding name and a description'],
  ),
];
const featureMapCases = [
  ...[
    [
      'relative-file',
      '[Read](../../../../spec/feature.test.ts)',
      '[Read](missing.md)',
      'targets a missing file',
    ],
    [
      'atx-heading-syntax',
      '## Supported title\n\n[Read](#supported-title)',
      'Supported title\n---------------\n\n[Read](#supported-title)',
      'Only ATX (#) headings are recognized; Setext headings are unsupported.',
    ],
    [
      'formatted-heading',
      '## **Formatted** `Code` <em>World</em>!\n\n[Read](#formatted-code-world)',
      '## **Formatted** `Code` <em>World</em>!\n\n[Read](#wrong)',
      'targets a missing heading anchor "#wrong"',
    ],
    [
      'relative-anchor',
      '[Read](#hello-world)',
      '[Read](#missing)',
      'targets a missing heading anchor "#missing"',
    ],
    [
      'github-slugs',
      '[Read](#hello-world) [Again](#hello-world-1)',
      '[Read](#Hello-World!)',
      'targets a missing heading anchor "#Hello-World!"',
    ],
    [
      'fragment-with-hash',
      '[Read](#hello-world)',
      '[Read](#hello-world#missing)',
      'targets a missing heading anchor "#hello-world#missing"',
    ],
    [
      'encoded-path',
      '[Read](../../../../spec/fixture%20notes.md#caf%C3%A9)',
      '[Read](../../../../spec/fixture%20notes.md#missing)',
      'targets a missing heading anchor "#missing"',
    ],
    [
      'reference-link',
      '[Read][target]\n\n[target]: #hello-world',
      '[Read][target]\n\n[target]: missing.md',
      'targets a missing file',
    ],
    [
      'first-reference-definition',
      '[Read][target]\n\n[target]: #hello-world\n[target]: missing.md',
      '[Read][target]\n\n[target]: missing.md\n[target]: #hello-world',
      'targets a missing file',
    ],
    [
      'external-url',
      '[External](https://example.invalid/#missing)',
      '[Read](missing.md)',
      'targets a missing file',
    ],
    [
      'inline-code',
      '`[Code](missing.md)`',
      '[Read](missing.md)',
      'targets a missing file',
    ],
    [
      'fenced-code',
      '```md\n[Example](missing.md)\n```',
      '[Read](missing.md)',
      'targets a missing file',
    ],
    [
      'same-file-and-empty',
      '[Top]() [Top](#) [Heading](#hello-world)',
      '[Read](%ZZ.md)',
      'has invalid URL encoding',
    ],
    [
      'index-relative-link',
      '[Fixture](app.fixture.md)\n[Source](../../../../spec/feature.test.ts)',
      '[Fixture](app.fixture.md)\n[Read](missing.md)',
      'link "missing.md" targets a missing file',
    ],
    [
      'index-heading-link',
      '[Fixture](app.fixture.md)\n[Heading](app.fixture.md#hello-world)',
      '[Fixture](app.fixture.md)\n[Heading](app.fixture.md#missing)',
      'targets a missing heading anchor "#missing"',
    ],
  ].map(([name, valid, invalid, error]) => {
    const file = `${featureFolders.web}/${name.startsWith('index-') ? 'README.md' : 'app.fixture.md'}`;
    const instructions = (links) =>
      `${webMap}\n# Hello, World!\n\n## Hello, World!\n\n${links}\n`;
    return featureMapCase(
      `markdown-${name}`,
      {
        [file]: name.startsWith('index-') ? invalid : instructions(invalid),
      },
      [error],
      {
        files: {
          ...featureMapFiles,
          [`${featureFolders.web}/app.fixture.md`]: instructions(''),
          'spec/fixture notes.md': '# Café\n',
        },
        valid: {
          [file]: name.startsWith('index-') ? valid : instructions(valid),
          'spec/fixture notes.md': '# Café\n',
        },
      },
    );
  }),
  ...[
    [
      'desktop',
      '[Fixture](app.fixture.md) (desktop)',
      '[Fixture](app.fixture.md)',
    ],
    ['web', '[Fixture](app.fixture.md)', '[Fixture](app.fixture.md) (desktop)'],
  ].map(([surface, valid, invalid]) =>
    featureMapCase(
      `index-shell-${surface}`,
      {
        [`${featureFolders[surface]}/README.md`]: invalid,
      },
      ['desktop tag that disagrees with shell:'],
      {
        valid: { [`${featureFolders[surface]}/README.md`]: valid },
      },
    ),
  ),
  featureMapCase(
    'index-table-shell',
    {
      [`${featureFolders.web}/README.md`]:
        '| Feature | Surface |\n| --- | --- |\n| [Fixture](app.fixture.md) | (desktop) |\n| [Native](app.native.md) | (desktop) |',
    },
    [
      'link "app.fixture.md" has a desktop tag that disagrees with shell: absent',
    ],
    {
      files: {
        ...featureMapFiles,
        'apps/web/features.ts': webIndex({
          '/': {
            'app.fixture': webFeature,
            'app.native': { ...webFeature, shell: 'desktop' },
          },
        }),
        [`${featureFolders.web}/app.native.md`]: webMap,
      },
      valid: {
        [`${featureFolders.web}/README.md`]:
          '| Feature | Surface |\n| --- | --- |\n| [Fixture](app.fixture.md) | web |\n| [Native](app.native.md) | (desktop) |',
      },
    },
  ),
  featureMapCase(
    'mobile-on-demand',
    {
      [`${featureFolders.desktop}/app.fixture.md`]: featureMap(
        'shell: desktop',
      ).replace('tests: [spec/feature.test.ts]', 'tests: []'),
    },
    [
      'its frontmatter holds at least one test, because web and desktop features have automated journeys.',
      'the desktop feature map is empty; add a valid feature map, because verification needs at least one executable journey for this surface',
    ],
    {
      valid: {
        [`${featureFolders.mobile}/app.fixture.md`]: featureMap(
          'screen: /',
        ).replace('tests: [spec/feature.test.ts]', 'tests: []'),
      },
    },
  ),

  ...[
    ['missing', 'Instructions without frontmatter.'],
    ['yaml', '---\nscreen: [\n---\nInstructions.'],
    ['field', featureMap('screen: /', 'extra: value')],
    [
      'shell',
      featureMap('screen: /').replace('screen: /', 'screen: /\nshell: web'),
    ],
    ['route', featureMap('route: home')],
    ['screen', featureMap('screen: home')],
    [
      'selectors',
      featureMap('screen: /').replace('selectors: [Review]', 'selectors: []'),
    ],
    [
      'api',
      featureMap('screen: /').replace('GET /api/session', 'get /api/session'),
    ],
  ].map(([name, content]) =>
    featureMapCase(
      `frontmatter-${name}`,
      {
        [`${featureFolders.mobile}/app.fixture.md`]: content,
      },
      [
        'its frontmatter holds route or screen, optional shell, selectors, tests and api; correct the metadata because verification reads these fields to reach and exercise the feature:',
        'the mobile feature map is empty; add a valid feature map, because verification needs at least one executable journey for this surface',
        'which no mobile map file names',
      ],
    ),
  ),
  featureMapCase(
    'web-index-missing-map',
    {
      'apps/web/features.ts': webIndex({
        '/': { 'app.fixture': webFeature, 'app.other': webFeature },
      }),
    },
    [
      'apps/web/features.ts: feature app.other has no map file .agents/skills/web-verify/features/app.other.md',
    ],
  ),
  featureMapCase(
    'web-index-unnamed-map',
    { [`${featureFolders.web}/app.extra.md`]: webMap },
    ['app.extra.md: no route in apps/web/features.ts names this feature'],
  ),
  featureMapCase(
    'web-index-duplicate-feature',
    {
      'apps/web/features.ts': webIndex({
        '/': { 'app.fixture': webFeature },
        '/pair': { 'app.fixture': webFeature },
      }),
    },
    [
      'apps/web/features.ts: feature app.fixture is also named under route /pair',
    ],
  ),
  featureMapCase(
    'web-index-empty-route',
    {
      'apps/web/features.ts': webIndex({
        '/': { 'app.fixture': webFeature },
        '/pair': {},
      }),
    },
    ['apps/web/features.ts: route /pair names no feature'],
  ),
  featureMapCase(
    'web-index-shape',
    {
      'apps/web/features.ts': webIndex({
        '/': { 'app.fixture': { ...webFeature, tests: [] } },
      }),
    },
    [
      'apps/web/features.ts: it exports features, each route naming its features with optional shell, tests and api',
      'the web feature map is empty; add a valid feature map, because verification needs at least one executable journey for this surface',
    ],
  ),
  featureMapCase(
    'file-name',
    {
      [`${featureFolders.web}/misc.md`]: webMap,
    },
    [
      'misc.md: a map file is <domain>.<capability>.md with <domain> one of access, projects, changes, files, git-actions, history, reviews, preferences, live, app, because the filename identifies the feature owner for verification',
    ],
  ),
  featureMapCase(
    'file-domain',
    {
      [`${featureFolders.desktop}/reviews.fixture.md`]:
        featureMap('shell: desktop'),
    },
    [
      'reviews.fixture.md: a map file is <domain>.<capability>.md with <domain> one of app, projects, access, because the filename identifies the feature owner for verification',
    ],
  ),
  featureMapCase(
    'folder',
    {},
    [
      "the desktop feature map folder is missing; create it with the surface's feature maps, because verification needs a discoverable path into each feature",
    ],
    {
      remove: [featureFolders.desktop],
    },
  ),
  featureMapCase(
    'empty',
    {},
    [
      'the desktop feature map is empty; add a valid feature map, because verification needs at least one executable journey for this surface',
      'README.md: link "app.fixture.md" targets a missing file',
    ],
    {
      remove: [`${featureFolders.desktop}/app.fixture.md`],
    },
  ),
  ...['mobile'].flatMap((surface) => {
    const page = 'screen';
    const wrong = 'route';
    const path = `${featureFolders[surface]}/app.fixture.md`;
    return [
      featureMapCase(
        `${page}-exists`,
        {
          [path]: featureMap(`${page}: /missing`),
        },
        [
          `${page} /missing is no page under the routes folder (/); name an existing page because verification must navigate to a rendered route`,
          `which no ${surface} map file names`,
        ],
      ),
      featureMapCase(
        `${page}-required`,
        {
          [path]: featureMap(''),
        },
        [
          `${page} names the page this feature lives on; set it because verification needs an entry point in the surface's router`,
          `which no ${surface} map file names`,
        ],
      ),
      featureMapCase(
        `${page}-field`,
        {
          [path]: featureMap(`${wrong}: /`),
        },
        [
          `a ${surface} map file names its page as ${page}; use that field because the surface's router determines how verification reaches the page`,
          `which no ${surface} map file names`,
        ],
      ),
      featureMapCase(
        `${page}-coverage`,
        {
          'apps/mobile/src/app/new.ios.tsx': 'export default NewPage;',
        },
        [
          `page at /new, which no ${surface} map file names as its ${page}; write the map file of a feature on that page, because every rendered page needs a verification entry point.`,
        ],
      ),
    ];
  }),
  ...[
    ['mobile', 'screen: /', 'screen-folder'],
    ['desktop', 'shell: desktop', 'desktop-folder'],
  ].map(([surface, page, name]) =>
    featureMapCase(
      `selector-${name}`,
      {
        [`${featureFolders[surface]}/app.fixture.md`]: featureMap(page).replace(
          'selectors: [Review]',
          'selectors: [Missing]',
        ),
      },
      ['selector "Missing" appears nowhere'],
    ),
  ),
  featureMapCase(
    'selector-shared',
    {
      'packages/client/src/label.ts': 'export const label = "SharedSuffix";',
    },
    ['selector "Shared" appears nowhere'],
    {
      files: {
        ...featureMapFiles,
        'packages/client/src/label.ts': 'export const label = "Shared";',
        [`${featureFolders.mobile}/app.fixture.md`]: featureMap(
          'screen: /',
        ).replace('selectors: [Review]', 'selectors: [Shared]'),
      },
    },
  ),
  featureMapCase(
    'test-exists',
    {
      'apps/web/features.ts': webIndex({
        '/': {
          'app.fixture': { ...webFeature, tests: ['spec/missing.test.ts'] },
        },
      }),
    },
    [
      'test spec/missing.test.ts does not exist; name an existing test because verification must point to runnable evidence',
    ],
  ),
  ...[
    'GET /api/missing',
    'POST /api/session',
    'GET /api/worktrees/:id/text',
  ].map((api) =>
    featureMapCase(
      'api-endpoint',
      {
        'apps/web/features.ts': webIndex({
          '/': { 'app.fixture': { ...webFeature, api: [api] } },
        }),
      },
      [
        `api ${api} is no endpoint declared in packages/contracts; use its exact method and parameter names because the server contract owns the callable API`,
      ],
      {
        valid: {
          'apps/web/features.ts': webIndex({
            '/': {
              'app.fixture': {
                ...webFeature,
                api: [
                  'GET /api/health',
                  'GET /api/session',
                  'GET /api/worktrees/:worktreeId/changes',
                  'GET /api/worktrees/:worktreeId/text',
                  'GET /api/worktrees/:worktreeId/git/status',
                  'PATCH /api/projects/:projectId',
                  'POST /api/worktrees/:worktreeId/walkthrough',
                ],
              },
            },
          }),
        },
      },
    ),
  ),
  ...['web', 'desktop', 'mobile'].map((surface) =>
    featureMapCase(
      'index-links',
      {
        [`${featureFolders[surface]}/README.md`]: 'No links.',
      },
      [
        'the index links every map file, and app.fixture.md is missing from it; add its link because the index is the discovery path for verification',
      ],
    ),
  ),
  featureMapCase('index-exists', {}, ['the index links every map file'], {
    remove: [`${featureFolders.desktop}/README.md`],
  }),
  featureMapCase(
    'desktop-e2e-coverage',
    {
      'apps/desktop/spec/e2e/window.e2e.ts': 'export {};',
    },
    [
      'window.e2e.ts: it tests a native desktop feature that no desktop map file names in its tests; add it to the tests of the map file of the feature it proves, or write that map file, because native journeys must be discoverable beside their feature instructions.',
    ],
    {
      valid: {
        'apps/desktop/spec/e2e/window.e2e.ts': 'export {};',
        [`${featureFolders.desktop}/app.fixture.md`]: featureMap(
          'shell: desktop',
        ).replace(
          'spec/feature.test.ts',
          'apps/desktop/spec/e2e/window.e2e.ts',
        ),
      },
    },
  ),
  featureMapCase(
    'screen-group',
    {
      'apps/mobile/src/app/(tabs)/worktrees/[worktreeId]/index.android.tsx':
        'export default Files;',
    },
    ['page at /worktrees/[worktreeId], which no mobile map file names'],
    {
      valid: {
        'apps/mobile/src/app/(tabs)/worktrees/[worktreeId]/index.android.tsx':
          'export default Files;',
        [`${featureFolders.mobile}/files.fixture.md`]: featureMap(
          'screen: /worktrees/[worktreeId]',
        ),
        [`${featureFolders.mobile}/README.md`]:
          '[Home](app.fixture.md) [Files](files.fixture.md)',
      },
    },
  ),
];

const configStrictness = [
  'strict',
  'noUncheckedIndexedAccess',
  'exactOptionalPropertyTypes',
  'noImplicitOverride',
  'noFallthroughCasesInSwitch',
  'verbatimModuleSyntax',
  'erasableSyntaxOnly',
];
const configRequiredRules = [
  'no-unused-vars',
  'typescript/consistent-type-imports',
  'typescript/no-deprecated',
  'typescript/no-explicit-any',
  'typescript/no-floating-promises',
  'typescript/no-misused-promises',
  'typescript/no-unnecessary-type-assertion',
  'typescript/no-unsafe-argument',
  'typescript/no-unsafe-assignment',
  'typescript/no-unsafe-call',
  'typescript/no-unsafe-member-access',
  'typescript/no-unsafe-return',
  'typescript/no-unsafe-type-assertion',
  'typescript/only-throw-error',
  'shadcn/no-raw-colors',
  'porcelain/no-node-globals',
];
const styleConfigCases = [
  ...['not JSON', '{}'].map((toolOutput) => ({
    name: `tool output fails closed: ${toolOutput}`,
    missingTool: true,
    toolOutput,
    status: 1,
    rules: [],
    details: [toolOutput === '{}' ? '{}' : 'SyntaxError'],
  })),
  { name: 'canonical configs and empty source', status: 0, rules: [] },
  ...[
    ['events-after-lane', 'warning', 1],
    ['use-case-input-is-contract', 'warning', 1],
    ['events-after-lane', 'error', 1],
    ['no-nested-lane', 'warning', 1],
    ['no-nested-lane', 'error', 1],
  ].map(([rule, severity, status]) => ({
    name: `${rule} ${severity} diagnostic has exit ${status}`,
    missingTool: true,
    toolOutput: JSON.stringify({
      number_of_files: 1,
      diagnostics: [
        {
          filename: 'architecture/fixture.ts',
          severity,
          code: `porcelain(${rule})`,
          message: 'A diagnostic, because the fixture plants one.',
        },
      ],
    }),
    status,
    findingCount: 1,
    rules: [],
  })),
  ...['events-after-lane', 'use-case-input-is-contract'].flatMap((rule) =>
    ['warn', ['warn'], 'off', undefined].map((level) => ({
      name: `${rule} requires error instead of ${JSON.stringify(level)}`,
      status: 1,
      rules: ['lint-config'],
      json: { 'vite.config.ts': { [`lint.rules.porcelain/${rule}`]: level } },
      tokens: [`porcelain/${rule}`],
    })),
  ),
  {
    name: 'required rule accepts array error level',
    status: 0,
    rules: [],
    json: {
      'vite.config.ts': { 'lint.rules.typescript/no-explicit-any': ['error'] },
    },
  },
  ...[false, undefined].map((value) => ({
    name: `typeAware ${String(value)}`,
    status: 1,
    rules: ['lint-config'],
    json: { 'vite.config.ts': { 'lint.options.typeAware': value } },
  })),
  ...[
    ['plugins empty', { plugins: [] }],
    ['plugins missing', { plugins: undefined }],
    ['plugins wrong', { plugins: ['react'] }],
    ['unsupported lint field', { ignorePatterns: [] }],
  ].map(([name, json]) => ({
    name,
    json: {
      'vite.config.ts': Object.fromEntries(
        Object.entries(json).map(([key, value]) => [`lint.${key}`, value]),
      ),
    },
    status: 1,
    rules: ['lint-config'],
  })),
  ...['off', undefined].map((value) => ({
    name: `required rules ${String(value)}`,
    status: 1,
    rules: ['lint-config'],
    json: {
      'vite.config.ts': Object.fromEntries(
        configRequiredRules.map((name) => [`lint.rules.${name}`, value]),
      ),
    },
    tokens: configRequiredRules,
  })),
  ...[
    { name: 'off', edits: { 'rules.shadcn/no-restyle': 'off' } },
    {
      name: 'widened to color',
      edits: {
        'rules.shadcn/no-restyle': ['error', { allow: ['layout', 'color'] }],
      },
    },
    {
      name: 'contract for every component',
      edits: {
        'rules.shadcn/no-restyle': [
          'error',
          {
            allow: ['layout', 'max-w-*'],
            contracts: [{ pattern: '.*', allow: ['color'] }],
          },
        ],
      },
    },
    {
      name: 'narrowed to features',
      edits: { files: ['apps/web/src/features/**'] },
    },
    {
      name: 'excluding feature views',
      edits: {
        excludeFiles: [
          'apps/web/src/components/ui/**',
          'apps/web/src/features/**',
        ],
      },
    },
  ].map(({ name, edits }) => ({
    name: `shadcn/no-restyle ${name}`,
    status: 1,
    rules: ['lint-config'],
    json: {
      'vite.config.ts': Object.fromEntries(
        Object.entries(edits).map(([key, value]) => [
          `lint.overrides.3.${key}`,
          value,
        ]),
      ),
    },
    tokens: ['shadcn/no-restyle'],
  })),
  {
    name: 'shadcn/no-restyle also set for every file',
    status: 1,
    rules: ['lint-config'],
    json: { 'vite.config.ts': { 'lint.rules.shadcn/no-restyle': 'error' } },
    tokens: ['shadcn/no-restyle'],
  },
  ...['', 'export default {', 'export default {}'].map((source) => ({
    name: `invalid Vite+ config ${JSON.stringify(source)}`,
    files: { 'vite.config.ts': source },
    rules: ['lint-config'],
    status: 1,
    tokens: ['must export lint and fmt settings'],
  })),
  ...['tsconfig.json', 'apps/web/tsconfig.json'].map((path) => ({
    name: `malformed ${path}`,
    files: { [path]: '{' },
    status: 1,
    rules: ['strict-json'],
    tokens: [path],
  })),
  ...[[], ['**']].map((patterns) => ({
    name: `formatter ignores ${JSON.stringify(patterns)}`,
    status: 1,
    rules: ['format-config'],
    json: { 'vite.config.ts': { 'fmt.ignorePatterns': patterns } },
  })),
  {
    name: 'nested lint configs and ignores',
    status: 1,
    rules: ['one-lint-config'],
    files: {
      'apps/web/.eslintrc.json': '{}',
      'apps/web/.oxlintignore': '**',
      'packages/.eslintignore': '**',
    },
    tokens: [
      'apps/web/.eslintrc.json',
      'apps/web/.oxlintignore',
      'packages/.eslintignore',
    ],
  },
  {
    name: 'nested format configs and ignores',
    status: 1,
    rules: ['format-config'],
    files: {
      'apps/web/.prettierrc': '{}',
      'apps/web/.oxfmtrc.json': '{}',
      'packages/.prettierignore': '**',
    },
    tokens: [
      'apps/web/.prettierrc',
      'apps/web/.oxfmtrc.json',
      'packages/.prettierignore',
    ],
  },
  {
    name: 'disable and enable directives across roots',
    status: 1,
    rules: ['disable-directives'],
    files: {
      'apps/web/src/directives.ts': [
        '//',
        ' eslint-disable\n',
        '/*',
        ' oxlint-enable */\nexport {};',
      ].join(''),
      'architecture/fixture.ts': [
        '//',
        ' oxlint-disable\n',
        '/*',
        ' eslint-enable */\nexport {};',
      ].join(''),
    },
    tokens: [
      'apps/web/src/directives.ts:1',
      'apps/web/src/directives.ts:2',
      'architecture/fixture.ts:1',
      'architecture/fixture.ts:2',
    ],
  },
  {
    name: 'tracked and untracked source outside roots',
    status: 1,
    rules: ['code-outside-lint-roots'],
    files: {
      'outside/tracked.ts': 'export {};',
      'outside/untracked.tsx': 'export {};',
    },
    tracked: 'outside/tracked.ts',
    tokens: ['outside/tracked.ts', 'outside/untracked.tsx'],
  },
  {
    name: 'native renderer owns Swift and Kotlin',
    status: 0,
    rules: [],
    files: {
      'apps/mobile/modules/porcelain-renderer/ios/Renderer.swift': '',
      'apps/mobile/modules/porcelain-renderer/android/src/main/java/expo/modules/porcelainrenderer/Renderer.kt':
        '',
    },
  },
  {
    name: 'native source outside renderer owner',
    status: 1,
    rules: ['mobile-native-source-owner'],
    files: {
      'apps/mobile/ios/Feature.swift': '',
      'apps/mobile/android/Feature.kt': '',
    },
    tokens: ['apps/mobile/ios/Feature.swift', 'apps/mobile/android/Feature.kt'],
  },
  ...[false, undefined].map((value) => ({
    name: `root strictness ${String(value)}`,
    status: 1,
    rules: ['tsconfig'],
    json: {
      'tsconfig.json': Object.fromEntries(
        configStrictness.map((flag) => [`compilerOptions.${flag}`, value]),
      ),
    },
    keys: configStrictness,
  })),
  ...[false, true].map((value) => ({
    name: `child cannot override strictness ${value}`,
    status: 1,
    rules: ['tsconfig'],
    json: {
      'packages/access/tsconfig.json': Object.fromEntries(
        configStrictness.map((flag) => [`compilerOptions.${flag}`, value]),
      ),
    },
    keys: configStrictness,
  })),
  ...['wrong.json', undefined].map((value) => ({
    name: `child extends ${String(value)}`,
    status: 1,
    rules: ['tsconfig'],
    json: { 'packages/access/tsconfig.json': { extends: value } },
    tokens: ['packages/access/tsconfig.json'],
  })),
  ...[[], undefined].map((value) => ({
    name: `child includes ${JSON.stringify(value)}`,
    status: 1,
    rules: ['tsconfig'],
    json: { 'packages/access/tsconfig.json': { include: value } },
    tokens: ['src/**/*.ts', 'spec/**/*.ts'],
  })),
  {
    name: 'child cannot add compiler options',
    status: 1,
    rules: ['tsconfig'],
    json: {
      'apps/server/tsconfig.json': {
        'compilerOptions.noEmit': false,
      },
    },
    tokens: ['apps/server/tsconfig.json'],
  },
  {
    name: 'domain cannot gain ambient DOM library',
    status: 1,
    rules: ['tsconfig'],
    json: {
      'packages/access/tsconfig.json': { 'compilerOptions.lib': ['DOM'] },
    },
    tokens: ['packages/access/tsconfig.json', '"types": []'],
  },
  {
    name: 'domain cannot gain ambient Node types',
    status: 1,
    rules: ['tsconfig'],
    json: {
      'packages/access/tsconfig.json': { 'compilerOptions.types': ['node'] },
    },
    tokens: ['packages/access/tsconfig.json'],
  },
  {
    name: 'browser cannot gain ambient Node types',
    status: 1,
    rules: ['tsconfig'],
    json: { 'apps/web/tsconfig.json': { 'compilerOptions.types': ['node'] } },
    tokens: ['apps/web/tsconfig.json'],
  },
  {
    name: 'domain and browser require explicit ambient types',
    status: 1,
    rules: ['tsconfig'],
    json: {
      'packages/access/tsconfig.json': { 'compilerOptions.types': undefined },
      'apps/web/tsconfig.json': { 'compilerOptions.types': undefined },
    },
    tokens: ['packages/access/tsconfig.json', 'apps/web/tsconfig.json'],
  },
  {
    name: 'missing tool is operational failure',
    missingTool: true,
    status: 1,
    rules: [],
  },
  { name: 'canonical recovery in a separate root', status: 0, rules: [] },
  ...[
    {
      name: 'jsPlugins empty',
      json: { 'vite.config.ts': { 'lint.jsPlugins': [] } },
      rules: ['lint-config'],
      tokens: ['loads the Porcelain and shadcn plugins'],
    },
    {
      name: 'jsPlugins absent',
      json: { 'vite.config.ts': { 'lint.jsPlugins': undefined } },
      rules: ['lint-config'],
      details: ['Missing key\n  at ["jsPlugins"]'],
    },
    {
      name: 'jsPlugins missing shadcn',
      json: {
        'vite.config.ts': {
          'lint.jsPlugins': ['./architecture/oxlint-plugin.mjs'],
        },
      },
      rules: ['lint-config'],
      tokens: ['loads the Porcelain and shadcn plugins'],
    },
    {
      name: 'unknown custom rule',
      json: {
        'vite.config.ts': { 'lint.rules.porcelain/not-a-rule': 'error' },
      },
      rules: ['lint-config'],
      tokens: ['names porcelain/not-a-rule, which the plugin does not define'],
    },
    {
      name: 'lint ignores every file',
      json: { 'vite.config.ts': { 'lint.ignorePatterns': ['**'] } },
      rules: ['lint-config'],
      details: ['Expected no excess property\n  at ["ignorePatterns"]'],
    },
  ].flatMap((fixture) =>
    ['server', 'web'].map((target) => ({
      ...fixture,
      name: `${fixture.name}: ${target}, tool available`,
      target,
      status: 1,
      stdout: '',
    })),
  ),
  {
    name: 'missing tool with valid config: web',
    target: 'web',
    missingTool: true,
    status: 1,
    rules: [],
  },
  ...['server', 'web'].flatMap((target) => [
    {
      name: `jsPlugins empty: ${target}, tool missing`,
      target,
      missingTool: true,
      json: { 'vite.config.ts': { 'lint.jsPlugins': [] } },
      status: 1,
      rules: ['lint-config'],
      stdout: '',
      tokens: ['loads the Porcelain and shadcn plugins'],
    },
    {
      name: `actual upstream lint violation: ${target}`,
      target,
      files: {
        [`${target === 'web' ? 'apps/web/src' : 'architecture'}/fixture.ts`]:
          'const unused = 1; export {};',
      },
      status: 1,
      rules: [],
      findings: ['eslint(no-unused-vars)'],
    },
    {
      name: `actual custom lint violation: ${target}`,
      target,
      files: {
        [`${target === 'web' ? 'apps/web/src' : 'architecture'}/fixture.ts`]:
          '// fixture comment\nexport {};',
      },
      status: 1,
      rules: [],
      findings: ['porcelain(no-comments)'],
    },
    {
      name: `config failure retains other policy order: ${target}`,
      target,
      json: { 'vite.config.ts': { 'lint.jsPlugins': [] } },
      files: { 'outside/fixture.ts': 'export {};' },
      status: 1,
      rules: ['code-outside-lint-roots', 'lint-config'],
      order: ['code-outside-lint-roots', 'lint-config'],
      stdout: '',
      tokens: ['outside/fixture.ts', 'loads the Porcelain and shadcn plugins'],
    },
    {
      name: `canonical recovery after lint and tool failures: ${target}`,
      target,
      status: 0,
      rules: [],
    },
  ]),
];

const nativeMigrationRegistry = (body) =>
  `export const nativeMigrations = Migrator.fromRecord({ ${body} });`;
const shippedNativeMigrations = `'001_adopt': Effect.void, '003_retain': Effect.gen(function* () { yield* sql\`ALTER TABLE example ADD COLUMN retained INTEGER NOT NULL DEFAULT 0\`; })`;

export const guardrailCases = [
  {
    rule: 'repository-sql',
    valid: 'sql`SELECT id FROM items WHERE ${sql.in("id", [1])}`;',
    query: 'SELECT id FROM items WHERE "id" IN (?)',
    cases: [
      {
        name: 'rejects a fragment in a variable',
        source: 'sql`SELECT ${fragment}`;',
        error:
          /fixture\.ts:4:.*Put SQL helpers directly inside the query template/,
      },
      {
        name: 'rejects an identifier in a variable',
        source: 'sql`SELECT ${identifier}`;',
        error:
          /fixture\.ts:4:.*Put SQL helpers directly inside the query template/,
      },
      {
        name: 'rejects an unsupported inline helper',
        source: 'sql`SELECT ${sql.literal("id")}`;',
        error: /fixture\.ts:4:.*Unsupported SQL interpolation literal/,
      },
      {
        name: 'rejects a raw SQL method',
        source: 'sql.unsafe("SELECT id FROM items");',
        error: /fixture\.ts:4:.*Use a SQL template and inline SQL helpers/,
      },
      {
        name: 'rejects a direct SQL constructor call',
        source: 'sql("id");',
        error:
          /fixture\.ts:4:.*Use a SQL template so SQLite can check the query/,
      },
    ],
  },
  {
    rule: 'native-migration-history',
    shipped: nativeMigrationRegistry(shippedNativeMigrations),
    cases: [
      {
        name: 'accepts a new numbered migration',
        current: nativeMigrationRegistry(
          `${shippedNativeMigrations}, '004_add': Effect.void`,
        ),
        problems: [],
      },
      {
        name: 'rejects an edited migration body',
        current: nativeMigrationRegistry(
          shippedNativeMigrations.replace('DEFAULT 0', 'DEFAULT 1'),
        ),
        problems: ['Shipped native migration edited: 003_retain.'],
      },
      {
        name: 'rejects an omitted registration',
        current: nativeMigrationRegistry("'001_adopt': Effect.void"),
        problems: ['Shipped native migration removed or renamed: 003_retain.'],
      },
      {
        name: 'rejects a renamed registration',
        current: nativeMigrationRegistry(
          shippedNativeMigrations.replace('003_retain', '003_keep'),
        ),
        problems: ['Shipped native migration removed or renamed: 003_retain.'],
      },
      {
        name: 'rejects a migration inserted before the shipped prefix ends',
        current: nativeMigrationRegistry(
          `${shippedNativeMigrations}, '002_inserted': Effect.void`,
        ),
        problems: [
          'Native migration added inside shipped history: 002_inserted. Use a new migration number.',
        ],
      },
    ],
  },
  { rule: 'style-config', cases: styleConfigCases },
  {
    rule: 'ci-action-pins',
    cases: [
      ...[
        ['full SHA', 'vendor/action@0123456789abcdef0123456789abcdef01234567'],
        [
          'uppercase SHA',
          'vendor/action@0123456789ABCDEF0123456789ABCDEF01234567',
        ],
        ['local action', './.github/actions/setup'],
      ].map(([name, action]) => ({
        name,
        workflow: { jobs: { check: { steps: [{ uses: action }] } } },
        problems: [],
      })),
      ...[
        ['release tag', 'vendor/action@v1'],
        ['branch', 'vendor/action@main'],
        ['short SHA', 'vendor/action@0123456'],
        ['missing ref', 'vendor/action'],
        ['empty reference', ''],
        [
          'invalid SHA',
          'vendor/action@0123456789abcdef0123456789abcdef0123456z',
        ],
        [
          'overlong SHA',
          'vendor/action@0123456789abcdef0123456789abcdef012345678',
        ],
        ['new mutable action', 'new-vendor/new-action@v99'],
      ].map(([name, action]) => ({
        name,
        workflow: { jobs: { check: { steps: [{ uses: action }] } } },
        problems: [
          {
            action,
            cause:
              'Third-party CI actions and reusable workflows require a full 40-character commit SHA.',
          },
        ],
      })),
      ...[
        ['local workflow', './.github/workflows/check.yml'],
        [
          'pinned reusable workflow',
          'vendor/repo/.github/workflows/check.yml@0123456789abcdef0123456789abcdef01234567',
        ],
      ].map(([name, action]) => ({
        name,
        workflow: { jobs: { check: { uses: action } } },
        problems: [],
      })),
      {
        name: 'mutable reusable workflow',
        workflow: {
          jobs: {
            check: { uses: 'vendor/repo/.github/workflows/check.yml@main' },
          },
        },
        problems: [
          {
            action: 'vendor/repo/.github/workflows/check.yml@main',
            cause:
              'Third-party CI actions and reusable workflows require a full 40-character commit SHA.',
          },
        ],
      },
      {
        name: 'mixed references',
        workflow: {
          jobs: {
            check: {
              steps: [
                { uses: './.github/actions/setup' },
                {
                  uses: 'vendor/action@0123456789abcdef0123456789abcdef01234567',
                },
                { run: 'true' },
                { uses: 'other/action@v1' },
              ],
            },
          },
        },
        problems: [
          {
            action: 'other/action@v1',
            cause:
              'Third-party CI actions and reusable workflows require a full 40-character commit SHA.',
          },
        ],
      },
      {
        name: 'no actions',
        workflow: { jobs: { check: { steps: [{ run: 'true' }] } } },
        problems: [],
      },
      { name: 'no jobs', workflow: {}, problems: [] },
    ],
  },
  {
    rule: 'ci-affected-selection',
    files: {
      'apps/web/spec/integration/changes-branch-base.test.tsx': 'export {};',
      'apps/web/spec/integration/access-remote-access.test.tsx': 'export {};',
    },
    cases: [
      {
        name: 'new architecture file selects rules',
        path: 'architecture/ci-fixture.mjs',
        source: 'export const fixture = true;',
        selected: [],
        rules: true,
      },
      ...['repository-queries', 'typescript-project'].map((name) => ({
        name: `${name} selects rules`,
        path: `architecture/${name}.ts`,
        source: 'export {};',
        selected: [],
        rules: true,
      })),
      ...[
        'packages/storage/spec/kit/native-database.ts',
        'packages/storage/spec/kit/repository-queries.ts',
        'packages/storage/scripts/native-migration-history.ts',
        'packages/storage/src/repositories/access/sqlite-device-store.ts',
        'packages/storage/src/db/migrate.ts',
        'packages/storage/drizzle/0000_initial.sql',
      ].map((path) => ({
        name: `${path} selects rules`,
        path,
        source: 'fixture',
        selected: path.endsWith('.sql')
          ? ['server', 'web-integration', 'web-e2e', 'desktop', 'storage']
          : ['web-e2e', 'storage'],
        rules: true,
      })),
      {
        name: 'storage dependency source selects rules',
        path: 'packages/access/src/models/ci-fixture.ts',
        source: 'export {};',
        selected: ['web-e2e'],
        rules: true,
      },
      {
        name: 'verification manifest selects rules',
        path: '.agents/skills/package.json',
        selected: [],
        rules: true,
      },
      {
        name: 'tsconfig in a dot directory selects rules',
        path: '.agents/skills/tsconfig.json',
        source: '{}',
        selected: [],
        rules: true,
      },
      {
        name: 'web view leaves rule fixtures unselected',
        rules: false,
        path: 'apps/web/src/features/files/views/ci-fixture.tsx',
        source: 'export const fixture = true;',
        selected: ['web-e2e'],
      },
      {
        name: 'unchanged selects nothing',
        selected: [],
        unitProjects: [],
        rules: false,
        shards: [1],
      },
      {
        name: 'release selects every runtime gate without changed files',
        release: true,
        rules: true,
        shards: [1, 2, 3, 4, 5, 6],
        selected: [
          'server',
          'web-integration',
          'web-e2e',
          'desktop',
          'storage',
          'package',
        ],
      },
      {
        name: 'desktop test helpers select their unit project',
        path: 'scripts/desktop-ci-fixture.spec.ts',
        source: 'export const fixture = true;',
        selected: [],
        unitProjects: ['@porcelain/desktop'],
      },
      {
        name: 'crash collector selects its desktop unit project',
        path: 'scripts/collect-desktop-crashes.sh',
        source: 'true',
        selected: [],
        unitProjects: ['@porcelain/desktop'],
      },
      {
        name: 'web rule test selects only web unit tests',
        shards: [1],
        path: 'apps/web/src/features/reviews/rules/ci-fixture.spec.ts',
        source: 'export const fixture = true;',
        selected: ['web-e2e'],
        unitProjects: ['@porcelain/web'],
      },
      {
        name: 'client source selects every web journey',
        shards: [1, 2, 3, 4, 5, 6],
        path: 'packages/client/src/ci-fixture.ts',
        source: 'export const fixture = true;',
        selected: ['web-e2e'],
      },
      {
        name: 'web feature spec selects browser integration and the web smoke',
        path: 'apps/web/spec/integration/ci-fixture.test.tsx',
        source: 'export const fixture = true;',
        selected: ['web-integration', 'web-e2e'],
        rules: true,
        browserShards: [1],
      },
      {
        name: 'web journey spec selects only web journeys',
        path: 'apps/web/spec/e2e/ci-fixture.e2e.ts',
        source: 'export const fixture = true;',
        selected: ['web-e2e'],
        rules: true,
      },
      {
        name: 'web test helper selects browser suites',
        path: 'apps/web/spec/kit/navigator.ts',
        source: 'export const fixture = true;',
        selected: ['web-integration', 'web-e2e'],
        rules: true,
      },
      ...['world', 'review-fixture', 'protocol'].map((name) => ({
        name: `exported ${name} fixture selects its runtime suites`,
        path: `apps/web/spec/kit/${name}.ts`,
        source: 'export const fixture = true;',
        selected:
          name === 'review-fixture'
            ? ['web-integration', 'web-e2e']
            : ['server', 'web-integration', 'web-e2e'],
        rules: true,
      })),
      {
        name: 'sandbox fake tool selects both integration harnesses and shards all browser specs',
        path: 'apps/server/spec/kit/coding-tool.ts',
        source: 'export {};',
        selected: ['server', 'web-integration', 'web-e2e'],
        rules: true,
        browserShards: [1, 2, 3, 4, 5, 6],
        integration: [
          'spec/integration/access-remote-access.test.tsx',
          'spec/integration/changes-branch-base.test.tsx',
          'spec/integration/ci-fixture.test.tsx',
        ],
      },
      {
        name: 'contract source selects every web journey',
        shards: [1, 2, 3, 4, 5, 6],
        rules: true,
        path: 'packages/contracts/src/shared/ci-fixture.ts',
        source: 'export const fixture = true;',
        selected: ['web-e2e'],
      },
      {
        name: 'server source selects every web journey',
        shards: [1, 2, 3, 4, 5, 6],
        path: 'apps/server/src/ci-fixture.ts',
        source: 'export const fixture = true;',
        selected: ['web-e2e'],
      },
      ...[
        'package.json',
        '.github/workflows/ci.yml',
        '.github/workflows/release.yml',
        'ci/check-plan.ts',
        'pnpm-workspace.yaml',
      ].map((path) => ({
        name: `${path} selects rule fixtures`,
        rules: true,
        path,
        selected:
          path === 'package.json' || path === 'pnpm-workspace.yaml'
            ? ['package']
            : [],
      })),
      {
        name: 'duplicate policy edits select rule fixtures',
        path: 'architecture/duplicate-policy.ts',
        source: 'export {};',
        rules: true,
        selected: [],
      },
      ...[
        {
          name: 'root Vite configuration selects every runtime gate and the preferred integration smoke',
          integration: ['spec/integration/changes-branch-base.test.tsx'],
        },
        {
          name: 'root Vite configuration selects an unchanged integration spec after deleting the preferred smoke',
          remove: ['apps/web/spec/integration/changes-branch-base.test.tsx'],
          integration: ['spec/integration/access-remote-access.test.tsx'],
        },
      ].map((fixture) => ({
        ...fixture,
        rules: true,
        path: 'vite.config.ts',
        selected: [
          'server',
          'web-integration',
          'web-e2e',
          'desktop',
          'storage',
          'package',
        ],
      })),
    ],
  },
  {
    rule: 'ci-task-inputs',
    requiredImports: {
      'test:rules': ['packages/changes/src/models/index.ts'],
      'web-integration': ['apps/server/spec/kit/coding-tool.ts'],
      server: ['apps/server/spec/kit/coding-tool.ts'],
      'web-e2e': ['apps/server/spec/kit/coding-tool.ts'],
    },
    runtimeSuites: {
      'web-integration': {
        roots: [
          'apps/web/vitest.config.ts',
          'apps/web/spec/integration/*.test.tsx',
          'apps/server/spec/kit/sandboxed-server.ts',
        ],
        files: ['packages/storage/drizzle/**/*.sql'],
      },
      server: {
        roots: [
          'vitest.integration.config.ts',
          'apps/server/spec/kit/global-setup.ts',
          'packages/client/spec/kit/global-setup.ts',
          'apps/server/spec/integration/*.integration.ts',
          'packages/client/spec/integration/*.integration.ts',
          '.agents/skills/spec/integration/*.integration.ts',
          'apps/server/spec/kit/sandboxed-server.ts',
        ],
        files: [
          'packages/storage/drizzle/**/*.sql',
          '.agents/skills/*/scripts/cli',
          '.agents/skills/*/scripts/**/*.mjs',
        ],
      },
      'web-e2e': {
        roots: [
          'apps/web/playwright.config.ts',
          'apps/web/vite.config.ts',
          'apps/web/spec/e2e/global-setup.ts',
          'apps/web/spec/e2e/**/*.e2e.ts',
          'apps/server/spec/kit/sandboxed-server.ts',
        ],
        files: ['packages/storage/drizzle/**/*.sql'],
      },
      desktop: {
        roots: [
          'apps/desktop/playwright.config.ts',
          'apps/desktop/spec/e2e/global-setup.ts',
          'apps/desktop/spec/e2e/**/*.e2e.ts',
          'apps/web/vite.config.ts',
        ],
        files: ['packages/storage/drizzle/**/*.sql'],
      },
    },
    negative: {
      task: 'test:rules',
      path: 'packages/changes/src/models/index.ts',
    },
  },
  {
    rule: 'ci-promotion-reuse',
    runs: [{ id: 71, run_attempt: 2 }],
    jobs: [{ name: 'main checks', conclusion: 'success', id: 19 }],
    cases: [
      {
        name: 'reuses the successful aggregate from the matching main attempt',
        output:
          'run=https://github.com/example/porcelain/actions/runs/71/attempts/2\n',
      },
      { name: 'runs full CI when no successful push matches', runs: [] },
      {
        name: 'runs full CI when a legacy push passed affected checks',
        jobs: [{ name: 'checks', conclusion: 'success', id: 19 }],
      },
      {
        name: 'runs full CI when the main aggregate was cancelled',
        jobs: [{ name: 'main checks', conclusion: 'cancelled', id: 19 }],
      },
      {
        name: 'runs full CI when release contributes a different tree',
        differentTree: true,
      },
      {
        name: 'runs full CI when the runs API is unavailable',
        apiUnavailable: true,
      },
      {
        name: 'rejects a promotion from outside this main branch',
        valid: false,
        status: 1,
      },
    ],
  },
  {
    rule: 'ci-required-checks',
    dependencyStoreWriter: 'units',
    dependencyStoreReaders: [
      'static',
      'package',
      'server-integration',
      'web-integration',
      'web-e2e',
      'migrations',
    ],
    unitCommand: 'pnpm check:unit --ci',
    webIntegrationShards:
      "${{ fromJSON(needs.affected.outputs.browser-shards || '[1]') }}",
    webIntegrationCommand:
      'pnpm --filter @porcelain/web test:integration --shard=${{ matrix.shard }}/${{ strategy.job-total }}',
    webE2eShardPlan: "${{ fromJSON(needs.affected.outputs.shards || '[1]') }}",
    webE2eCases: [
      {
        name: 'a full browser job uses the matrix shard total',
        shard: '2',
        jobTotal: '3',
        specs: [],
        commands: ['--shard=2/3'],
        status: 0,
      },
      {
        name: 'focused browser job runs the changed spec and pairing smoke independently',
        shard: '1',
        specs: [
          'spec/e2e/projects-open-folder.e2e.ts',
          'spec/e2e/access-pairing.e2e.ts',
        ],
        commands: [
          'spec/e2e/projects-open-folder.e2e.ts --workers=1',
          'spec/e2e/access-pairing.e2e.ts --workers=1',
        ],
        status: 0,
      },
      {
        name: 'a pairing spec edit gets an independent routing smoke',
        shard: '1',
        specs: [
          'spec/e2e/access-pairing.e2e.ts',
          'spec/e2e/app-routing.e2e.ts',
        ],
        commands: [
          'spec/e2e/access-pairing.e2e.ts --workers=1',
          'spec/e2e/app-routing.e2e.ts --workers=1',
        ],
        status: 0,
      },
      {
        name: 'a missing or failing changed spec fails the browser job before smoke',
        shard: '1',
        specs: [
          'spec/e2e/projects-open-folder.e2e.ts',
          'spec/e2e/access-pairing.e2e.ts',
        ],
        reject: 'spec/e2e/projects-open-folder.e2e.ts',
        commands: ['spec/e2e/projects-open-folder.e2e.ts --workers=1'],
        status: 1,
      },
    ],
    needs: {
      affected: {
        result: 'success',
        outputs: {
          package: 'true',
          server: 'true',
          'web-integration': 'true',
          'web-e2e': 'true',
          storage: 'true',
          desktop: 'true',
        },
      },
      static: { result: 'success' },
      units: { result: 'success' },
      package: { result: 'success' },
      'server-integration': { result: 'success' },
      'web-integration': { result: 'success' },
      'web-e2e': { result: 'success' },
      migrations: { result: 'success' },
      'desktop-e2e': { result: 'success' },
      'desktop-e2e-mac': { result: 'skipped' },
    },
    optional: [
      ['package', 'package'],
      ['server-integration', 'server'],
      ['web-integration', 'web-integration'],
      ['web-e2e', 'web-e2e'],
      ['migrations', 'storage'],
      ['desktop-e2e', 'desktop'],
    ],
    cases: [
      {
        name: 'all selected jobs succeed, including matrix aggregates',
        status: 0,
      },
      {
        name: 'release checks pass when full CI was reused and the Mac suite passed',
        promotion: true,
        reusedRun:
          'https://github.com/example/porcelain/actions/runs/71/attempts/2',
        results: { 'desktop-e2e-mac': 'success' },
        status: 0,
      },
      ...['skipped', 'cancelled', 'failure'].map((result) => ({
        name: `a promotion that reused CI fails when the Mac suite is ${result}`,
        promotion: true,
        reusedRun:
          'https://github.com/example/porcelain/actions/runs/71/attempts/2',
        results: { 'desktop-e2e-mac': result },
        status: 1,
      })),
      {
        name: 'a full promotion fails without the Mac suite',
        promotion: true,
        status: 1,
      },
      {
        name: 'a full promotion passes with the Mac suite',
        promotion: true,
        results: { 'desktop-e2e-mac': 'success' },
        status: 0,
      },
      {
        name: 'release checks fail when planning fails despite a reuse output',
        reusedRun:
          'https://github.com/example/porcelain/actions/runs/71/attempts/2',
        promotion: true,
        results: { affected: 'failure', 'desktop-e2e-mac': 'success' },
        status: 1,
      },
      ...[
        ['package', 'package'],
        ['server-integration', 'server'],
        ['web-integration', 'web-integration'],
        ['web-e2e', 'web-e2e'],
        ['migrations', 'storage'],
        ['desktop-e2e', 'desktop'],
      ].flatMap(([job, output]) => [
        {
          name: `${job}: unselected skip`,
          results: { [job]: 'skipped' },
          outputs: { [output]: 'false' },
          status: 0,
        },
        {
          name: `${job}: selected skip`,
          results: { [job]: 'skipped' },
          status: 1,
        },
        {
          name: `${job}: missing selection`,
          missingOutputs: [output],
          status: 1,
        },
        ...['', 'FALSE', 'null', 'yes', false, null, {}, []].flatMap((value) =>
          ['success', 'skipped'].map((result) => ({
            name: `${job}: invalid selection ${JSON.stringify(value)} with ${result}`,
            results: { [job]: result },
            outputs: { [output]: value },
            status: 1,
          })),
        ),
        {
          name: `${job}: skip with missing selection`,
          results: { [job]: 'skipped' },
          missingOutputs: [output],
          status: 1,
        },
        {
          name: `${job}: successful unselected run`,
          outputs: { [output]: 'false' },
          status: 0,
        },
        {
          name: `${job}: unselected failure`,
          results: { [job]: 'failure' },
          outputs: { [output]: 'false' },
          status: 1,
        },
        {
          name: `${job}: unselected cancellation`,
          results: { [job]: 'cancelled' },
          outputs: { [output]: 'false' },
          status: 1,
        },
      ]),
      ...['affected', 'static', 'units'].map((job) => ({
        name: `${job}: unconditional skip`,
        results: { [job]: 'skipped' },
        status: 1,
      })),
      ...[
        'affected',
        'static',
        'units',
        'package',
        'server-integration',
        'web-integration',
        'web-e2e',
        'migrations',
        'desktop-e2e',
      ].flatMap((job) => [
        ...['failure', 'cancelled', '', null, 'unknown'].map((result) => ({
          name: `${job}: result ${JSON.stringify(result)}`,
          results: { [job]: result },
          status: 1,
        })),
        { name: `${job}: missing need`, missingJobs: [job], status: 1 },
        { name: `${job}: missing result`, missingResults: [job], status: 1 },
      ]),
      {
        name: 'nothing selected',
        results: {
          package: 'skipped',
          'server-integration': 'skipped',
          'web-integration': 'skipped',
          'web-e2e': 'skipped',
          migrations: 'skipped',
          'desktop-e2e': 'skipped',
        },
        outputs: {
          package: 'false',
          server: 'false',
          'web-integration': 'false',
          'web-e2e': 'false',
          storage: 'false',
          desktop: 'false',
        },
        status: 0,
      },
      { name: 'empty needs object', raw: '{}', status: 1 },
      { name: 'null needs', raw: 'null', status: 1 },
      { name: 'array needs', raw: '[]', status: 1 },
      { name: 'empty needs text', raw: '', status: 1 },
      { name: 'malformed needs JSON', raw: '{', status: 1 },
    ],
  },
  {
    rule: 'server-handler-coverage',
    completeLogs: [
      { registered: ['GET /api/inventory'], requested: ['GET /api/inventory'] },
    ],
    missingToolLogs: [{ registered: ['GET /api/inventory'], requested: [] }],
    error: 'Route coverage: no integration test reached GET /api/inventory;',
  },
  {
    rule: 'mobile-react-compiler',
    path: 'apps/mobile/src/components/ui/use-compiler-fixture.ts',
    valid: `import { useEffect, useState } from 'react';
export function useCompilerFixture(value: (() => string) | undefined) {
  const [result, setResult] = useState<string>();
  useEffect(() => {
    try {
      if (!value) { setResult('Syntax highlighting could not load.'); return; }
      setResult(value());
    } catch { setResult('Syntax highlighting could not load.'); }
  }, [value]);
  return result;
}`,
    invalid: `import { useEffect, useState } from 'react';
export function useCompilerFixture(value: (() => string) | undefined) {
  const [result, setResult] = useState<string>();
  useEffect(() => {
    try {
      if (!value) throw new Error('Syntax highlighting could not load.');
      setResult(value());
    } catch { setResult('Syntax highlighting could not load.'); }
  }, [value]);
  return result;
}`,
    errors: [
      'apps/mobile/src/components/ui/use-compiler-fixture.ts:6:',
      'must compile with React Compiler for ios',
      'because all_errors makes a compiler bailout fail the Metro bundle',
      'Support ThrowStatement inside of try/catch',
    ],
  },
  {
    rule: 'knip-expo-destination-anchor',
    path: '/fixture/apps/mobile/src/app/(settings)/_layout.tsx',
    valid:
      "import { Stack } from 'expo-router'; export const unstable_settings = { anchor: 'settings' }; export default function Layout() { return <Stack><Stack.Screen name='settings' /></Stack>; }",
    invalid:
      "import { Stack } from 'expo-router'; export default function Layout() { return <Stack><Stack.Screen name='settings' /></Stack>; }",
  },
  {
    rule: 'knip-expo-destination-anchor',
    path: '/fixture/apps/mobile/src/app/(settings)/_layout.tsx',
    valid:
      "import { Stack } from 'expo-router'; export const unstable_settings = { anchor: 'settings' as const } satisfies { anchor: string }; export default function Layout() { return <Stack />; }",
    invalid:
      "import { Stack } from 'expo-router'; const anchor = 'settings'; export const unstable_settings = { anchor }; export default function Layout() { return <Stack />; }",
  },
  {
    rule: 'knip-expo-destination-anchor',
    path: '/fixture/apps/mobile/src/app/(tabs)/(reviews,worktrees)/_layout.tsx',
    valid:
      "import { TabStack } from '../../../shell/tab-stack'; export const unstable_settings = { reviews: { anchor: 'index' }, worktrees: { anchor: 'worktrees' } }; export default function Layout({ segment }) { return <TabStack segment={segment} />; }",
    invalid:
      "import { TabStack } from '../../../shell/tab-stack'; export const unstable_settings = { reviews: { anchor: 'index' }, worktrees: {} }; export default function Layout({ segment }) { return <TabStack segment={segment} />; }",
  },
  {
    rule: 'no-nested-ternary',
    path: 'apps/web/src/features/files/views/probe-view.tsx',
    valid:
      "export function title(a: boolean, b: boolean) { if (a) return 'A'; return b ? 'B' : 'C'; }",
    invalid:
      "export const title = (a: boolean, b: boolean) => a ? 'A' : b ? 'B' : 'C';",
    errors: ['eslint(no-nested-ternary)'],
  },
  {
    rule: 'no-nested-ternary',
    path: 'apps/mobile/src/features/files/views/probe-view.tsx',
    valid:
      "export function title(a: boolean, b: boolean) { if (a) return 'A'; return b ? 'B' : 'C'; }",
    invalid:
      "export const title = (a: boolean, b: boolean) => a ? 'A' : b ? 'B' : 'C';",
    errors: ['eslint(no-nested-ternary)'],
  },
  {
    rule: 'no-nested-ternary',
    path: 'apps/web/src/app/probe-shell.tsx',
    valid:
      "export function title(a: boolean, b: boolean) { if (a) return 'A'; return b ? 'B' : 'C'; }",
    invalid:
      "export const title = (a: boolean, b: boolean) => a ? 'A' : b ? 'B' : 'C';",
    errors: ['eslint(no-nested-ternary)'],
  },
  {
    rule: 'no-nested-ternary',
    path: 'apps/mobile/src/shell/probe-shell.tsx',
    valid:
      "export function title(a: boolean, b: boolean) { if (a) return 'A'; return b ? 'B' : 'C'; }",
    invalid:
      "export const title = (a: boolean, b: boolean) => a ? 'A' : b ? 'B' : 'C';",
    errors: ['eslint(no-nested-ternary)'],
  },
  {
    rule: 'knip-expo-framework-exports',
    path: '/fixture/apps/mobile/src/app/(settings)/_layout.tsx',
    source:
      "export const unstable_settings = { anchor: 'settings' };\nexport const unrelated = true;\nexport default function Layout() { return null; }",
    expected:
      "/** @public */\nexport const unstable_settings = { anchor: 'settings' };\nexport const unrelated = true;\n/** @public */\nexport default function Layout() { return null; }",
  },
  {
    rule: 'knip-expo-framework-exports',
    path: '/fixture/apps/mobile/src/app/(settings)/_layout.tsx',
    source:
      "const settings = { anchor: 'settings' };\nexport { settings as unstable_settings };",
    expected:
      "const settings = { anchor: 'settings' };\n/** @public */\nexport { settings as unstable_settings };",
  },
  {
    rule: 'knip-expo-framework-exports',
    path: '/fixture/apps/mobile/src/app/(settings)/_layout.tsx',
    source:
      "export const unstable_settings = { anchor: 'settings' }, unrelated = true;",
    expected:
      "export const unstable_settings = { anchor: 'settings' }, unrelated = true;",
  },
  {
    rule: 'knip-expo-framework-exports',
    path: '/fixture/apps/mobile/src/features/access/views/settings-screen.tsx',
    source: "export const unstable_settings = { anchor: 'settings' };",
    expected: "export const unstable_settings = { anchor: 'settings' };",
  },
  ...featureMapCases,
  ...agentTextCases,
  ...[
    'export const mergeView = Atom.readable((get) => AsyncResult.isFailure(get(merge)));',
    'export const mergeView = Atom.map(merge, (result) => AsyncResult.isFailure(result));',
  ].map((view) => ({
    rule: 'command-result-through-view',
    files: {
      'packages/client/tsconfig.json': JSON.stringify({
        compilerOptions: { target: 'esnext', module: 'nodenext', noEmit: true },
        include: ['src/**/*.ts'],
      }),
      'packages/client/src/shared/api/command-view.ts':
        "import { AsyncResult, Atom } from 'effect/reactivity'; export const commandView = <I, A, E, V>(command: Atom.AtomResultFn<I, A, E>, view: (result: AsyncResult.AsyncResult<A, E>) => V) => Atom.readable((get) => view(get(command)));",
      'packages/client/src/features/projects/commands/merge.ts':
        "import { Effect } from 'effect'; import { Atom } from 'effect/reactivity'; export const merge = Atom.fn((_: void) => Effect.succeed(1));",
    },
    valid: {
      'packages/client/src/features/projects/commands/merge-view.ts':
        "import { AsyncResult, Atom } from 'effect/reactivity'; import { commandView } from '../../../shared/api/command-view.ts'; import { merge } from './merge.ts'; export const mergeView = commandView(merge, (result) => AsyncResult.isFailure(result)); export const mergePending = Atom.readable((get) => get(merge).waiting);",
    },
    invalid: {
      'packages/client/src/features/projects/commands/merge-view.ts': `import { AsyncResult, Atom } from 'effect/reactivity'; import { merge } from './merge.ts'; ${view}`,
    },
    errors: ['command-result-through-view'],
  })),
  {
    rule: 'worktree-use-case-checks',
    files: {
      'packages/projects/src/services/check-worktree-service.ts':
        'export class CheckWorktreeService { execute(input: { worktreeId: string }): string { return input.worktreeId; } }',
    },
    valid: {
      'apps/server/src/use-cases/files/read-file.ts':
        "import { CheckWorktreeService } from '../../../../../packages/projects/src/services/check-worktree-service.ts'; export class ReadFileUseCase { private readonly checkWorktree = new CheckWorktreeService(); execute(input: { worktreeId: string }): string { return this.checkWorktree.execute(input); } }",
    },
    invalid: {
      'apps/server/src/use-cases/files/read-file.ts':
        'export class ReadFileUseCase { execute(input: { worktreeId: string }): string { return input.worktreeId; } }',
    },
    errors: ['worktree-use-case-checks'],
  },
  {
    rule: 'eqeqeq',
    valid: 'export const equal = (value: unknown) => value === null;',
    invalid: 'export const equal = (value: unknown) => value == null;',
    errors: ['eslint(eqeqeq)'],
  },
  {
    rule: 'native-effect-diagnostics',
    valid: `import { Effect, Schema } from 'effect';
class Refused extends Schema.TaggedError<Refused>()('Refused', { message: Schema.String }) {}
const save = Effect.gen(function* () {
  yield* Effect.void;
  return yield* Effect.fail(new Refused({ message: 'Refused' }));
});
const settled = Effect.exit(save);`,
    invalid: `import { Effect } from 'effect';
Effect.succeed('never executed');
const save = Effect.fail(new Error('Refused'));`,
    errors: ['TS377001', 'TS377023'],
  },
  {
    rule: 'native-transport-types',
    valid:
      "import { Effect, Schema } from 'effect';\nimport { HttpApi, HttpApiBuilder, HttpApiClient, HttpApiEndpoint, HttpApiGroup } from 'effect/http-api';\nimport type { HttpClient } from 'effect/http';\nconst api = HttpApi.make('test').add(HttpApiGroup.make('files').add(HttpApiEndpoint.post('save', '/api/files/:id', { params: Schema.Struct({ id: Schema.String }), payload: Schema.Struct({ text: Schema.String }), success: Schema.Struct({ fingerprint: Schema.String }) })));\ndeclare const httpClient: HttpClient.HttpClient;\nconst client = Effect.runSync(HttpApiClient.makeWith(api, { httpClient })).files;\nconst handlers = HttpApiBuilder.group(api, 'files', (handlers) => handlers.handle('save', ({ params, payload }) => Effect.succeed({ fingerprint: params.id + payload.text })));\nconst request = client.save({ params: { id: 'tree' }, payload: { text: 'saved' } });\nimport { Rpc, RpcClient, RpcGroup } from 'effect/rpc';\nconst group = RpcGroup.make(Rpc.make('save', { payload: Schema.Struct({ text: Schema.String }), success: Schema.Struct({ fingerprint: Schema.String }) }));\ndeclare const rpcClient: RpcClient.FromGroup<typeof group>;\nconst rpcHandlers = group.toLayer({ save: ({ text }) => Effect.succeed({ fingerprint: text }) });\nconst rpcRequest = rpcClient.save({ text: 'saved' });\nimport { AtomHttpApi } from 'effect/reactivity';\nimport { Layer } from 'effect';\nimport { HttpClient as NativeHttpClient } from 'effect/http';\nclass Client extends AtomHttpApi.Service<Client>()('Client', { api, httpClient: Layer.succeed(NativeHttpClient.HttpClient, httpClient) }) {}\nconst nativeRequest = Client.query('files', 'save', { params: { id: 'tree' }, payload: { text: 'saved' } });",
    invalid:
      "import { Effect, Schema } from 'effect';\nimport { HttpApi, HttpApiBuilder, HttpApiClient, HttpApiEndpoint, HttpApiGroup } from 'effect/http-api';\nimport type { HttpClient } from 'effect/http';\nconst api = HttpApi.make('test').add(HttpApiGroup.make('files').add(HttpApiEndpoint.post('save', '/api/files/:id', { params: Schema.Struct({ id: Schema.String }), payload: Schema.Struct({ text: Schema.String }), success: Schema.Struct({ fingerprint: Schema.String }) })));\ndeclare const httpClient: HttpClient.HttpClient;\nconst client = Effect.runSync(HttpApiClient.makeWith(api, { httpClient })).files;\nconst incomplete = HttpApiBuilder.group(api, 'files', (handlers) => handlers);\nconst invalidHandler = HttpApiBuilder.group(api, 'files', (handlers) => handlers.handle('save', () => Effect.succeed({ fingerprint: 123 })));\nconst invalidRequest = client.save({ params: { id: 'tree' }, payload: { text: 123 } });\nconst missingRequest = client.missing({});\nimport { Rpc, RpcClient, RpcGroup } from 'effect/rpc';\nconst group = RpcGroup.make(Rpc.make('save', { payload: Schema.Struct({ text: Schema.String }), success: Schema.Struct({ fingerprint: Schema.String }) }));\ndeclare const rpcClient: RpcClient.FromGroup<typeof group>;\nconst rpcHandlers = group.of({ save: () => Effect.succeed({ fingerprint: 123 }) });\nconst rpcRequest = rpcClient.save({ text: 123 });\nimport { AtomHttpApi } from 'effect/reactivity';\nimport { Layer } from 'effect';\nimport { HttpClient as NativeHttpClient } from 'effect/http';\nclass Client extends AtomHttpApi.Service<Client>()('Client', { api, httpClient: Layer.succeed(NativeHttpClient.HttpClient, httpClient) }) {}\nconst nativeRequest = Client.query('files', 'save', { params: { id: 'tree' }, payload: { text: 123 } });",
    errors: 'TS2322 TS2375 TS2322 TS2339 TS2322 TS2322 TS2322'.split(' '),
  },
  {
    rule: 'native-client-state-types',
    valid:
      "import { Effect, Redacted, type Context } from 'effect';\nimport { AccessStore } from '__CLIENT_ACCESS__';\nimport { ProjectSelectionStore } from '__CLIENT_SELECTION__';\ndeclare const access: Context.Service.Shape<typeof AccessStore>;\ndeclare const selection: Context.Service.Shape<typeof ProjectSelectionStore>;\nconst saved = access.save({environmentId: 'computer', name: 'Computer', address: 'http://localhost', credential: Redacted.make('secret')});\nconst selected = selection.selectWorkspace('computer', 'project', 'tree');\nconst remotes = access.state.value.remotes;\nimport { OperationStore } from '__CLIENT_OPERATIONS__';\ndeclare const operations: Context.Service.Shape<typeof OperationStore>;\nconst pending = operations.state.value.operations.get('fetch');\nimport { WriteQueues } from '__CLIENT_QUEUES__';\nconst writes = WriteQueues.use((queues) => queues.run(['comments', 'tree'], Effect.succeed('written')));\nconst written = Effect.runPromise(Effect.provide(writes, WriteQueues.layer));\nimport { AccessSession } from '__CLIENT_SESSION__';\nimport { ConnectionFactory, RemoteConnectionFactory } from '__CLIENT_FACTORY__';\nimport { RemoteConnections } from '__CLIENT_REMOTE_CONNECTIONS__';\nimport { Layer } from 'effect';\ndeclare const session: Context.Service.Shape<typeof AccessSession>;\ndeclare const factory: Context.Service.Shape<typeof ConnectionFactory>;\nconst admitted = session.beginConnection(true);\ndeclare const pool: Context.Service.Shape<typeof RemoteConnections>;\nconst connections = pool.state.value;\nconst sessionGraph = Layer.build(AccessSession.layer.pipe(Layer.provide(Layer.succeed(ConnectionFactory, factory))));\ndeclare const remoteFactory: Context.Service.Shape<typeof RemoteConnectionFactory>;\nconst remoteGraph = Layer.build(RemoteConnections.layer.pipe(Layer.provide(Layer.succeed(RemoteConnectionFactory, remoteFactory))));",
    invalid:
      "import { Effect, Redacted, type Context } from 'effect';\nimport { AccessStore } from '__CLIENT_ACCESS__';\nimport { ProjectSelectionStore } from '__CLIENT_SELECTION__';\ndeclare const access: Context.Service.Shape<typeof AccessStore>;\ndeclare const selection: Context.Service.Shape<typeof ProjectSelectionStore>;\nEffect.runSync(AccessStore.pipe(Effect.provide(AccessStore.layer)));\naccess.state.set({remotes: [], status: 'ready', error: undefined});\naccess.state.value.remotes.push({environmentId: 'computer', name: 'Computer', address: 'http://localhost', credential: Redacted.make('secret')});\nselection.state.value.selections.computer = {projectId: 'project', worktreeId: 'tree'};\nimport { OperationStore } from '__CLIENT_OPERATIONS__';\ndeclare const operations: Context.Service.Shape<typeof OperationStore>;\noperations.state.value.operations.clear();\nimport { WriteQueues } from '__CLIENT_QUEUES__';\nconst writes = WriteQueues.use((queues) => queues.run(['comments', 'tree'], Effect.succeed('written')));\nconst written = Effect.runPromise(writes);\nimport { AccessSession } from '__CLIENT_SESSION__';\nimport { RemoteConnections } from '__CLIENT_REMOTE_CONNECTIONS__';\ndeclare const pool: Context.Service.Shape<typeof RemoteConnections>;\ndeclare const session: Context.Service.Shape<typeof AccessSession>;\nEffect.runSync(AccessSession.pipe(Effect.provide(AccessSession.layer)));\nsession.state.set({connection: null, generation: 0, writerIdentity: undefined});\npool.state.value.push({});\nconst wrong = session.beginConnection('automatic');\nEffect.runSync(RemoteConnections.pipe(Effect.provide(RemoteConnections.layer)));\npool.state.set([]);\nconst wrongRemotes = pool.synchronize('computer');\nimport { RemoteConnectionFactory } from '__CLIENT_FACTORY__';\ndeclare const remoteFactory: Context.Service.Shape<typeof RemoteConnectionFactory>;\nEffect.runPromise(remoteFactory.open({environmentId: 'computer', name: 'Computer', address: 'http://localhost', credential: Redacted.make('secret')}));",
    errors:
      'TS2379 TS377004 TS2339 TS2339 TS2542 TS2339 TS2379 TS377004 TS2379 TS377004 TS2339 TS2339 TS2345 TS2379 TS377004 TS2339 TS2345 TS2379 TS377004'.split(
        ' ',
      ),
  },
  {
    rule: 'native-process-types',
    valid:
      "import { Effect, type Context } from 'effect';\nimport { ChildProcessSpawner } from 'effect/process';\nimport { runCommand } from '__PROCESS_COMMAND__';\ndeclare const spawner: Context.Service.Shape<typeof ChildProcessSpawner.ChildProcessSpawner>;\nconst input = { command: 'git', args: ['status'], maxBytes: 1024, processGroup: { lingerMs: 250, cleanupMs: 5000, pollMs: 10 } };\nconst result = Effect.runPromise(runCommand(input).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner)));",
    invalid:
      "import { Effect } from 'effect';\nimport { runCommand } from '__PROCESS_COMMAND__';\nconst input = { command: 'git', args: ['status'], maxBytes: 1024, processGroup: { lingerMs: 250, cleanupMs: 5000, pollMs: 10 } };\nconst result = Effect.runPromise(runCommand(input));\nconst wrong = runCommand({ ...input, maxBytes: '1024' });",
    errors: ['TS2379', 'TS377004', 'TS2322'],
  },
  {
    rule: 'native-agent-types',
    valid:
      "import { Effect, type Context } from 'effect';\nimport { CommitPlanner, CodexProvider, ClaudeProvider } from '__COMMIT_PLANNING__';\ndeclare const codex: Context.Service.Shape<typeof CodexProvider>;\ndeclare const claude: Context.Service.Shape<typeof ClaudeProvider>;\nconst limits = { maxGroups: 20, maxPaths: 2000, maxMessageLength: 16384, maxPathLength: 4096 };\nconst planner = Effect.runSync(CommitPlanner.pipe(Effect.provide(CommitPlanner.layer(limits)), Effect.provideService(CodexProvider, codex), Effect.provideService(ClaudeProvider, claude)));\nconst plan = planner.plan({ mode: 'message', model: 'claude:sonnet', paths: ['README.md'], evidence: 'diff' });",
    invalid:
      "import { Effect, type Context } from 'effect';\nimport { CommitPlanner } from '__COMMIT_PLANNING__';\nconst limits = { maxGroups: 20, maxPaths: 2000, maxMessageLength: 16384, maxPathLength: 4096 };\nconst planner = Effect.runSync(CommitPlanner.pipe(Effect.provide(CommitPlanner.layer(limits))));\ndeclare const subject: Context.Service.Shape<typeof CommitPlanner>;\nconst plan = subject.plan({ mode: 'message', model: 'claude:sonnet', paths: [123], evidence: 'diff' });",
    errors: ['TS2379', 'TS377004', 'TS2322'],
  },
  {
    rule: 'worktree-transaction-types',
    valid:
      "import { Effect, type Context } from 'effect';\nimport { admittedRead, withReadLease } from '__ADMISSION__';\nimport type { Lanes } from '__LANES__';\ndeclare const lanes: Context.Service.Shape<typeof Lanes>;\nconst transaction = lanes.transaction('review', () => withReadLease('tree', admittedRead('tree', Effect.succeed('text'))), (text) => Effect.succeed(text), () => Effect.void);",
    invalid:
      "import { Effect, type Context } from 'effect';\nimport { admittedRead, withReadLease } from '__ADMISSION__';\nimport type { Lanes } from '__LANES__';\ndeclare const lanes: Context.Service.Shape<typeof Lanes>;\nconst transaction = lanes.transaction('review', () => Effect.succeed('prepared'), () => admittedRead('tree', Effect.succeed('text')), () => Effect.void);",
    errors: ['TS2375', 'TS377004'],
  },
  {
    rule: 'worktree-capability-types',
    valid: `import { Effect } from 'effect';
import { admittedRead, admittedWrite, withReadLease, withWriteLease } from '__ADMISSION__';
const read = admittedRead('tree', Effect.succeed('text'));
const write = admittedWrite('tree', () => Effect.succeed('written'));
Effect.runPromise(withReadLease('tree', read));
Effect.runPromise(withWriteLease('tree', Effect.andThen(read, write)));`,
    invalid: `import { Effect } from 'effect';
import { admittedRead, admittedWrite, withReadLease, WorktreeRead } from '__ADMISSION__';
const read = admittedRead('tree', Effect.succeed('text'));
const write = admittedWrite('tree', () => Effect.succeed('written'));
Effect.runPromise(read);
Effect.runPromise(withReadLease('tree', write));
Effect.runPromise(Effect.provideService(read, WorktreeRead, { assert: () => undefined }));`,
    errors: ['TS2379', 'TS377004', 'TS2379', 'TS377004', 'TS2739'],
  },
  {
    rule: 'worktree-transaction-types',
    valid:
      "import { Effect, type Context } from 'effect'; import type { Lanes } from '__LANES__'; declare const lanes: Context.Service.Shape<typeof Lanes>; const run = lanes.run(['P', 'R'], 'write', () => Effect.succeed('saved')); const commit = lanes.commit(['P', 'R'], () => Effect.succeed('saved'), () => Effect.void); const transaction = lanes.transaction(['P', 'R'], () => Effect.succeed('prepared'), () => Effect.succeed('saved'), () => Effect.void);",
    invalid:
      "import { Effect, type Context } from 'effect'; import type { Lanes } from '__LANES__'; declare const lanes: Context.Service.Shape<typeof Lanes>; const run = lanes.run([], 'write', () => Effect.succeed('saved')); const commit = lanes.commit([], () => Effect.succeed('saved'), () => Effect.void); const transaction = lanes.transaction([], () => Effect.succeed('prepared'), () => Effect.succeed('saved'), () => Effect.void);",
    errors: ['TS2345', 'TS2345', 'TS2345'],
  },
  ...['run', 'commit', 'transaction'].flatMap((operation) => {
    const call = (owners) =>
      operation === 'run'
        ? `return yield* lanes.run(${owners}, 'write', () => receipts.claimExecution());`
        : operation === 'commit'
          ? `return yield* lanes.commit(${owners}, () => receipts.claimExecution(), () => Effect.void);`
          : `return yield* lanes.transaction(${owners}, () => Effect.void, () => receipts.claimExecution(), () => Effect.void);`;
    const workflow = (body) =>
      `import { Context, Effect, Layer } from 'effect'; import { GitActionReceiptStore } from '../../../../packages/git-actions/src/ports/git-action-receipt-store.ts'; import { Lanes } from './lanes.ts'; import { LaneKeys } from './lane-keys.ts'; declare const unknownKey: string; declare const owners: readonly [string, ...string[]]; export class GitActionWorkflow extends Context.Service<GitActionWorkflow, { readonly execute: () => Effect.Effect<boolean>; }>()('@porcelain/server/GitActionWorkflow') { static readonly layer = Layer.effect(GitActionWorkflow, Effect.gen(function* () { const receipts = yield* GitActionReceiptStore; const lanes = yield* Lanes; const keys = yield* LaneKeys; return { execute: Effect.fn('GitActionWorkflow.execute')(function* () { ${body} }), }; })); }`;
    return [
      ['single-owner control', 'keys.receipts()', 'keys.access()'],
      [
        'tuple lacks table owner',
        '[keys.access(), keys.receipts()]',
        '[keys.access(), keys.inventory()]',
      ],
      [
        'tuple has unknown element',
        '[keys.receipts(), keys.access()]',
        '[keys.receipts(), unknownKey]',
      ],
      ['tuple is not literal', '[keys.receipts(), keys.access()]', 'owners'],
      [
        'tuple has unresolvable spread',
        '[keys.receipts(), keys.access()]',
        '[keys.receipts(), ...owners]',
      ],
      ['empty tuple', '[keys.receipts()]', '[]'],
      ['no lane', '[keys.receipts(), keys.access()]', undefined],
    ].map(([name, valid, invalid]) => ({
      rule: 'lane-per-table',
      name: `${operation}: ${name}`,
      files: {
        'packages/git-actions/src/ports/git-action-receipt-store.ts':
          "import { Context, type Effect } from 'effect'; export interface GitActionReceiptStore { claimExecution(): Effect.Effect<boolean>; } export const GitActionReceiptStore = Context.Service<'@porcelain/git-actions/GitActionReceiptStore', GitActionReceiptStore>('@porcelain/git-actions/GitActionReceiptStore');",
        'apps/server/src/runtime/lanes.ts':
          "import { Context, type Effect } from 'effect'; type Owners = string | readonly [string, ...string[]]; export class Lanes extends Context.Service<Lanes, { readonly commit: (key: Owners, work: () => Effect.Effect<boolean>, committed: () => Effect.Effect<void>) => Effect.Effect<boolean>; readonly run: (key: Owners, mode: string, work: () => Effect.Effect<boolean>) => Effect.Effect<boolean>; readonly transaction: (key: Owners, prepare: () => Effect.Effect<void>, commit: () => Effect.Effect<boolean>, committed: () => Effect.Effect<void>) => Effect.Effect<boolean>; }>()('@porcelain/server/Lanes') {}",
        'apps/server/src/runtime/lane-keys.ts':
          "import { Context } from 'effect'; export class LaneKeys extends Context.Service<LaneKeys, { readonly receipts: () => string; readonly access: () => string; readonly inventory: () => string; }>()('@porcelain/server/LaneKeys') {}",
      },
      valid: {
        'apps/server/src/runtime/git-action-workflow.ts': workflow(call(valid)),
      },
      invalid: {
        'apps/server/src/runtime/git-action-workflow.ts': workflow(
          invalid === undefined
            ? 'return yield* receipts.claimExecution();'
            : call(invalid),
        ),
      },
      errors:
        invalid === undefined
          ? ['lane-per-table', 'lane-mode-matches-service']
          : ['lane-per-table'],
    }));
  }),
  {
    rule: 'lane-per-table',
    name: 'draft comment writes use the repository reviews lane',
    files: {
      'packages/reviews/src/ports/draft-comment-store.ts':
        "import { Context, type Effect } from 'effect'; export interface DraftCommentStore { insert(): Effect.Effect<void>; } export const DraftCommentStore = Context.Service<'@porcelain/reviews/DraftCommentStore', DraftCommentStore>('@porcelain/reviews/DraftCommentStore');",
      'apps/server/src/runtime/lanes.ts':
        "import { Context, type Effect } from 'effect'; export class Lanes extends Context.Service<Lanes, { readonly run: (key: string, mode: string, work: () => Effect.Effect<void>) => Effect.Effect<void>; }>()('@porcelain/server/Lanes') {}",
      'apps/server/src/runtime/lane-keys.ts':
        "import { Context } from 'effect'; export class LaneKeys extends Context.Service<LaneKeys, { readonly reviews: () => string; readonly project: () => string; }>()('@porcelain/server/LaneKeys') {}",
    },
    ...Object.fromEntries(
      [
        ['valid', 'reviews'],
        ['invalid', 'project'],
      ].map(([result, lane]) => [
        result,
        {
          'apps/server/src/runtime/draft-comment-workflow.ts': `import { Context, Effect, Layer } from 'effect'; import { DraftCommentStore } from '../../../../packages/reviews/src/ports/draft-comment-store.ts'; import { Lanes } from './lanes.ts'; import { LaneKeys } from './lane-keys.ts'; export class DraftCommentWorkflow extends Context.Service<DraftCommentWorkflow, { readonly execute: () => Effect.Effect<void>; }>()('@porcelain/server/DraftCommentWorkflow') { static readonly layer = Layer.effect(DraftCommentWorkflow, Effect.gen(function* () { const store = yield* DraftCommentStore; const lanes = yield* Lanes; const keys = yield* LaneKeys; return { execute: Effect.fn('DraftCommentWorkflow.execute')(function* () { yield* lanes.run(keys.${lane}(), 'write', () => store.insert()); }), }; })); }`,
        },
      ]),
    ),
    errors: ['lane-per-table'],
  },
  {
    rule: 'lane-per-table',
    valid: {
      'packages/reviews/src/ports/github-account-store.ts':
        'export interface GitHubAccountStore { read(): string; detect(): void; override(): void; }',
    },
    invalid: {
      'packages/reviews/src/ports/unregistered-account-store.ts':
        'export interface UnregisteredAccountStore { read(): string; detect(): void; }',
    },
    errors: ['lane-per-table'],
  },
  {
    rule: 'lane-per-table',
    valid: {
      'apps/server/src/ports/device-connection-store.ts':
        'export interface DeviceConnectionStore { insert(): void; }',
    },
    invalid: {
      'apps/server/src/ports/new-connection-store.ts':
        'export interface NewConnectionStore { insert(): void; }',
    },
    errors: ['lane-per-table'],
  },
  {
    rule: 'lane-per-table',
    files: {
      'apps/server/src/use-cases/reviews/list-reviewed-files.ts':
        "import { ListReviewedFilesService } from '../../../../../packages/reviews/src/services/list-reviewed-files-service.ts'; export class ListReviewedFilesUseCase { constructor(private readonly service: ListReviewedFilesService, private readonly lanes: { run(key: string, mode: string, body: () => string[]): string[] }, private readonly laneKeys: { reviews(): string }) {} execute() { return this.lanes.run(this.laneKeys.reviews(), 'read', () => this.service.execute()); } }",
    },
    valid: {
      'packages/reviews/src/ports/reviewed-file-store.ts':
        'export interface ReviewedFileStore { list(): string[]; }',
      'packages/reviews/src/services/list-reviewed-files-service.ts':
        "import type { ReviewedFileStore as Store } from '../ports/review-store.ts'; export class ListReviewedFilesService { constructor(private readonly store: Store) {} execute(): string[] { return this.store.list(); } }",
    },
    invalid: {
      'packages/reviews/src/ports/reviewed-file-store.ts':
        'export interface NewReviewedFileStore { list(): string[]; }',
      'packages/reviews/src/services/list-reviewed-files-service.ts':
        "import type { NewReviewedFileStore as Store } from '../ports/review-store.ts'; export class ListReviewedFilesService { constructor(private readonly store: Store) {} execute(): string[] { return this.store.list(); } }",
    },
    errors: ['lane-per-table'],
  },
  {
    rule: 'lane-per-table',
    valid: {
      'packages/access/src/ports/device-store.ts':
        'export type DeviceStore = { save(): void };',
    },
    invalid: {
      'packages/access/src/ports/new-device-store.ts':
        'export type NewDeviceStore = { save(): void };',
    },
    errors: ['lane-per-table'],
  },
  ...[
    {
      rule: 'lane-per-table',
      call: 'return yield* lanes.commit(keys.access(), () => receipts.claimExecution());',
    },
    {
      rule: 'lane-mode-matches-service',
      call: "return yield* lanes.run(keys.receipts(), 'read', () => receipts.claimExecution());",
    },
  ].map(({ rule, call }) => {
    const workflow = (body) =>
      `import { Context, Effect, Layer } from 'effect'; import { GitActionReceiptStore } from '../../../../packages/git-actions/src/ports/git-action-receipt-store.ts'; import { Lanes } from './lanes.ts'; import { LaneKeys } from './lane-keys.ts'; export class GitActionWorkflow extends Context.Service<GitActionWorkflow, { readonly execute: () => Effect.Effect<boolean>; }>()('@porcelain/server/GitActionWorkflow') { static readonly layer = Layer.effect(GitActionWorkflow, Effect.gen(function* () { const receipts = yield* GitActionReceiptStore; const lanes = yield* Lanes; const keys = yield* LaneKeys; return { execute: Effect.fn('GitActionWorkflow.execute')(function* () { ${body} }), }; })); }`;
    return {
      rule,
      files: {
        'packages/git-actions/src/ports/git-action-receipt-store.ts':
          "import { Context, type Effect } from 'effect'; export interface GitActionReceiptStore { claimExecution(): Effect.Effect<boolean>; } export const GitActionReceiptStore = Context.Service<'@porcelain/git-actions/GitActionReceiptStore', GitActionReceiptStore>('@porcelain/git-actions/GitActionReceiptStore');",
        'apps/server/src/runtime/lanes.ts':
          "import { Context, type Effect } from 'effect'; export class Lanes extends Context.Service<Lanes, { readonly commit: (key: string, work: () => Effect.Effect<boolean>) => Effect.Effect<boolean>; readonly run: (key: string, mode: string, work: () => Effect.Effect<boolean>) => Effect.Effect<boolean>; }>()('@porcelain/server/Lanes') {}",
        'apps/server/src/runtime/lane-keys.ts':
          "import { Context } from 'effect'; export class LaneKeys extends Context.Service<LaneKeys, { readonly receipts: () => string; readonly access: () => string; }>()('@porcelain/server/LaneKeys') {}",
      },
      valid: {
        'apps/server/src/runtime/git-action-workflow.ts': workflow(
          'return yield* lanes.commit(keys.receipts(), () => receipts.claimExecution());',
        ),
      },
      invalid: {
        'apps/server/src/runtime/git-action-workflow.ts': workflow(call),
      },
      errors: [rule],
    };
  }),

  ...[
    ['Review', '<Button>Review</Button>', 'export class ReviewService {}'],
    ['Name', 'label="Name"', 'const environmentName = "local";'],
    ['Unmark ', 'label="Unmark all"', 'const label = "reUnmark all";'],
    [
      'review-file',
      'data-testid="review-file"',
      'data-testid="review-file-menu"',
    ],
    ['a+b', 'label="a+b"', 'label="aab"'],
    ['Timeline of ', '`Timeline of ${path}`', 'const readTimeline = path;'],
  ].map(([selector, valid, invalid]) => ({
    rule: 'feature-selector',
    selector,
    valid,
    invalid,
  })),
  {
    rule: 'duplicate-ceiling',
    ceilings: { server: 2, tooling: 1 },
    source: duplicateFixtureSource,
  },
  ...[
    ['ci/copy.ts', 'architecture/copy-again.ts'],
    ['scripts/copy.ts', '.agents/skills/new-verifier/scripts/copy-again.ts'],
    ['architecture/copy.mjs', 'scripts/copy-again.mjs'],
    ['packages/new-domain/spec/kit/copy.ts', 'scripts/copy-again.ts'],
    ['.agents/skills/verify-core/copy.ts', 'scripts/copy-again.ts'],
    ['apps/server/spec/kit/copy.ts', 'apps/web/spec/kit/copy-again.ts'],
    ['ci/copy.ts', 'ci/copy-again.spec.ts'],
  ].map(([first, second]) => ({
    rule: 'duplicate-code',
    scope: 'tooling',
    rejected: !second.endsWith('.spec.ts'),
    first,
    second,
    valid: 'export const label = "Unique";',
    invalid: first.endsWith('.mjs')
      ? duplicateFixtureSource
          .replace(': readonly string[]', '')
          .replace(': string', '')
      : duplicateFixtureSource,
  })),
  {
    rule: 'duplicate-code',
    scope: 'server',
    first: 'apps/server/src/copy.ts',
    second: 'packages/git/src/copy-again.ts',
    valid: 'export const label = "Unique";',
    invalid: duplicateFixtureSource,
  },
  {
    rule: 'duplicate-code',
    scope: 'server',
    first: 'apps/server/src/copy.ts',
    second: 'packages/git/src/copy-again.spec.ts',
    valid: 'export const label = "Unique";',
    invalid: duplicateFixtureSource,
    rejected: false,
  },
  {
    rule: 'duplicate-code',
    first: 'apps/web/src/copy.ts',
    second: 'apps/mobile/src/copy-again.spec.ts',
    valid: 'export const label = "Unique";',
    invalid: duplicateFixtureSource,
  },
  {
    rule: 'duplicate-code',
    first: 'apps/mobile/src/components/ui/menu.ios.tsx',
    second: 'apps/mobile/src/components/ui/menu.android.tsx',
    valid: 'export const label = "Unique";',
    invalid: duplicateFixtureSource,
  },
];

export const workspaceBoundaryCases = [
  {
    rule: 'workspace-relative-imports-stay-owned',
    valid: {
      'apps/server/spec/kit/read.ts':
        "import { value } from './value.ts'; export const result = value;",
      'apps/server/spec/kit/value.ts': 'export const value = 1;',
    },
    invalid: {
      'apps/server/spec/kit/read.ts':
        "import { value } from '../../../mobile/spec/kit/value.ts'; export const result = value;",
      'apps/mobile/spec/kit/value.ts': 'export const value = 1;',
    },
  },
];
