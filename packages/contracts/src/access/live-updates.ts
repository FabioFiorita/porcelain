import { Schema } from 'effect';
import { Rpc, RpcGroup } from 'effect/rpc';
import {
  LIVE_CHANGED_PATHS,
  LIVE_PATHS_PER_WORKTREE,
  LIVE_PROJECTS,
  LIVE_WORKTREES,
} from '../shared/limits.ts';
import { gitActionReceiptSchema } from '../shared/git-action-receipt.ts';
import { relativePathSchema } from '../shared/relative-path.ts';
import { worktreeIdSchema } from '../shared/schema.ts';
import { walkthroughActivitySchema } from '@porcelain/walkthroughs/models';
import type { DeviceRoute } from './pairing.ts';
import type { Principal } from './principal.ts';

export const liveSubscriptionSchema = Schema.Struct({
  projects: Schema.Array(Schema.String.check(Schema.isUUID())).check(
    Schema.isMaxLength(LIVE_PROJECTS),
  ),
  worktrees: Schema.Array(
    Schema.Struct({
      projectId: Schema.String.check(Schema.isUUID()),
      worktreeId: worktreeIdSchema,
      paths: Schema.Array(relativePathSchema).check(
        Schema.isMaxLength(LIVE_PATHS_PER_WORKTREE),
      ),
    }),
  ).check(Schema.isMaxLength(LIVE_WORKTREES)),
}).annotate({ parseOptions: { onExcessProperty: 'error' } });

export const LIVE_REVISION_HEADER = 'x-porcelain-live-revision';

const liveRevisionSchema = Schema.Number.check(Schema.isInt()).check(
  Schema.isGreaterThanOrEqualTo(0),
);

export const liveRevisionHeaderSchema = Schema.NumberFromString.check(
  Schema.isInt(),
).check(Schema.isGreaterThanOrEqualTo(0));

export const liveNoticeSchema = Schema.Union([
  Schema.Struct({ type: Schema.Literal('ready') }),
  Schema.Struct({
    type: Schema.Literal('subscribed'),
    revision: liveRevisionSchema,
  }),
  Schema.Struct({ type: Schema.Literal('inventory') }),
  Schema.Struct({
    type: Schema.Literal('walkthrough'),
    change: Schema.Literals(['run', 'conversations']),
    projectId: Schema.String,
    worktreeId: worktreeIdSchema,
    activity: Schema.optional(walkthroughActivitySchema),
  }),
  Schema.Struct({
    type: Schema.Literal('walkthrough-ready'),
    runId: Schema.String,
    projectId: Schema.String.check(Schema.isUUID()),
    worktreeId: worktreeIdSchema,
  }),
  Schema.Struct({
    type: Schema.Literal('git-action'),
    projectId: Schema.String.check(Schema.isUUID()),
    worktreeId: worktreeIdSchema,
    receipt: gitActionReceiptSchema,
  }),
  Schema.Struct({
    type: Schema.Literal('project'),
    projectId: Schema.String.check(Schema.isUUID()),
    change: Schema.Literals(['files', 'preferences']),
  }),
  Schema.Struct({
    type: Schema.Literal('worktree'),
    projectId: Schema.String.check(Schema.isUUID()),
    worktreeId: worktreeIdSchema,
    change: Schema.Literals(['files', 'git', 'reviewed', 'comments']),
    paths: Schema.optional(
      Schema.Array(Schema.String).check(Schema.isMaxLength(LIVE_CHANGED_PATHS)),
    ),
  }),
]);

export type LiveNotice = typeof liveNoticeSchema.Type;

export const LiveUpdatesRpc = RpcGroup.make(
  Rpc.make('notices', { success: liveNoticeSchema, stream: true }),
  Rpc.make('follow', { payload: liveSubscriptionSchema }),
);

export const issueLiveTicketResponseSchema = Schema.Struct({
  ticket: Schema.String,
  expiresAt: Schema.String,
});

export type IssueLiveTicketRequest = { viewer: Principal; route: DeviceRoute };
export type IssueLiveTicketResponse = typeof issueLiveTicketResponseSchema.Type;

export const liveUpdatesQuerySchema = Schema.Struct({
  ticket: Schema.optional(Schema.String),
});
export const liveUpgradeResponseSchema = Schema.Undefined;
