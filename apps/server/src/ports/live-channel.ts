import type { LiveNotice } from '@porcelain/contracts/access';

export type LiveRetirementReason =
  | 'missed-pong'
  | 'notice-backlog'
  | 'notice-delivery-failed';

export type LiveChannel = {
  send(notice: LiveNotice): Effect.Effect<void>;
  ping(): Effect.Effect<void>;
  terminate(reason: LiveRetirementReason): Effect.Effect<void>;
};
import type { Effect } from 'effect';
