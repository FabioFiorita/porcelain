import { Context, type Effect } from 'effect';

type PushMessage = {
  title: string;
  body: string;
  data: Readonly<Record<string, string>>;
};

export interface PushSender {
  readonly send: (
    tokens: readonly string[],
    message: PushMessage,
  ) => Effect.Effect<{ readonly unknownTokens: readonly string[] }>;
}
export const PushSender = Context.Service<
  '@porcelain/server/PushSender',
  PushSender
>('@porcelain/server/PushSender');
