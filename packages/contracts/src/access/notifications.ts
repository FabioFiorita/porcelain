import { Schema } from 'effect';
import type { Principal } from './principal.ts';

const expoPushTokenSchema = Schema.String.check(
  Schema.isPattern(/^Expo(?:nent)?PushToken\[[^\][\s]{1,200}\]$/),
);

export const setNotificationsRequestSchema = Schema.Struct({
  token: Schema.NullOr(expoPushTokenSchema),
});
export const setNotificationsResponseSchema = Schema.Undefined;

export type SetNotificationsInput =
  typeof setNotificationsRequestSchema.Type & {
    viewer: Principal;
  };
export type SetNotificationsResponse =
  typeof setNotificationsResponseSchema.Type;

export const WALKTHROUGHS_CHANNEL = 'walkthroughs';
