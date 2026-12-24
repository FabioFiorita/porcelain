import { Duration, Effect, Layer, Schedule, Schema } from 'effect';
import { HttpClient, HttpClientRequest, HttpClientResponse } from 'effect/http';
import { PushSender } from '../../ports/push-sender.ts';

const EXPO_PUSH_ADDRESS = 'https://exp.host/--/api/v2/push/send';
// The Android app makes this channel: apps/mobile/src/features/notifications/adapters/push-platform.android.ts.
const ANDROID_CHANNEL = 'walkthroughs';
const ANSWER_WITHIN = Duration.seconds(10);
const RETRIES = 2;
const FIRST_RETRY_AFTER = Duration.seconds(5);

const ticketsSchema = Schema.Struct({
  data: Schema.Array(
    Schema.Struct({
      status: Schema.String,
      details: Schema.optional(
        Schema.Struct({ error: Schema.optional(Schema.String) }),
      ),
    }),
  ),
});

export const expoPushSenderLayer = Layer.effect(
  PushSender,
  Effect.gen(function* () {
    const client = yield* HttpClient.HttpClient;
    return PushSender.of({
      send: Effect.fn('ExpoPushSender.send')(function* (tokens, message) {
        const request = HttpClientRequest.post(EXPO_PUSH_ADDRESS).pipe(
          HttpClientRequest.acceptJson,
          HttpClientRequest.bodyJsonUnsafe(
            tokens.map((to) => ({
              to,
              sound: 'default',
              priority: 'high',
              channelId: ANDROID_CHANNEL,
              ...message,
            })),
          ),
        );
        const tickets = yield* client.execute(request).pipe(
          Effect.flatMap(HttpClientResponse.filterStatusOk),
          Effect.flatMap((response) => response.json),
          Effect.flatMap(Schema.decodeUnknownEffect(ticketsSchema)),
          Effect.map(({ data }) => data),
          Effect.timeout(ANSWER_WITHIN),
          Effect.retry({
            while: ({ _tag }) => _tag !== 'TimeoutError',
            times: RETRIES,
            schedule: Schedule.exponential(FIRST_RETRY_AFTER),
          }),
          Effect.catch((error) =>
            Effect.logWarning('The push service took no notification').pipe(
              Effect.annotateLogs({ reason: error._tag }),
              Effect.as([]),
            ),
          ),
        );
        const refusals = tickets.filter(({ status }) => status !== 'ok');
        if (refusals.length > 0)
          yield* Effect.logWarning('The push service refused a phone').pipe(
            Effect.annotateLogs({
              reasons: refusals.map(({ details }) => details?.error),
            }),
          );
        return {
          unknownTokens: tokens.filter(
            (_, index) =>
              tickets[index]?.details?.error === 'DeviceNotRegistered',
          ),
        };
      }),
    });
  }),
);
