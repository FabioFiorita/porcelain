import { Context, type Effect } from 'effect';

export type PushMessage = {
  title: string;
  body: string;
  data: Readonly<Record<string, string>>;
};

export interface PushSender {
  /** Answers with the tokens the push service no longer knows. */
  readonly send: (
    tokens: readonly string[],
    message: PushMessage,
  ) => Effect.Effect<readonly string[]>;
}
export const PushSender = Context.Service<
  '@porcelain/server/PushSender',
  PushSender
>('@porcelain/server/PushSender');
