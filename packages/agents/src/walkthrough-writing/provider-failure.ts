import { Effect } from 'effect';
import { WalkthroughFailedError } from '@porcelain/walkthroughs/errors';

export const providerFailure = (
  provider: 'codex' | 'claude',
  detail: string,
  stopped?: string,
) => {
  const name = provider === 'codex' ? 'Codex' : 'Claude';
  const reason =
    /invalid_json_schema|invalid schema|invalid.*(?:output|response).*format/i.test(
      detail,
    )
      ? 'invalid output format'
      : /invalid_request_error|invalid request|HTTP 400/i.test(detail)
        ? 'invalid request'
        : undefined;
  return new WalkthroughFailedError({
    kind: 'other',
    message:
      reason === undefined
        ? (stopped ?? `${name} stopped before completing the request.`)
        : `${name} rejected the request: ${reason}.`,
  });
};

export const failure = (
  kind: WalkthroughFailedError['kind'],
  message: string,
) => new WalkthroughFailedError({ kind, message });

export const unavailableWriter = (writer: {
  provider: string;
  model: string;
}) =>
  failure(
    'other',
    `The walkthrough model ${writer.provider}/${writer.model} is unavailable. Install the CLI and sign in, or choose another model in walkthrough settings.`,
  );

const modelRefused = (detail: string) =>
  /model.*(?:not.*(?:available|exist|found|support)|unavailable|no access)|no access.*model/i.test(
    detail,
  );

const signedOut =
  /not logged in|not signed in|sign in again|please (?:re-?)?run .*login|authentication_error|oauth|token.*expired|unauthorized/i;

const LIMIT =
  /^.*(?:(?:hit|reached) your .*limit|(?:usage|spend|spending|rate) limit|out of (?:extra )?usage|requires usage credits|credit balance is too low|quota exceeded).*$/im;
const MAX_LIMIT_LENGTH = 300;

const temporaryFailure = (provider: 'codex' | 'claude', detail: string) => {
  const name = provider === 'codex' ? 'Codex' : 'Claude';
  const line = LIMIT.exec(detail)?.[0].trim();
  const limit =
    line === undefined || !line.includes('{')
      ? line
      : /"message":\s*"([^"\\]+)"/.exec(line)?.[1];
  if (limit !== undefined && limit.length <= MAX_LIMIT_LENGTH)
    return failure('unavailable', limit);
  if (
    line !== undefined ||
    /rate_limit|too many requests|insufficient_quota/i.test(detail)
  )
    return failure(
      'unavailable',
      `${name} reached a limit on your account. Try again later.`,
    );
  if (/overloaded|at capacity|\b529\b/i.test(detail))
    return failure(
      'unavailable',
      `${name} is overloaded. Try again in a few minutes.`,
    );
  if (
    /unable to connect|connection error|can't reach|fetch failed|ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT|stream disconnected/i.test(
      detail,
    )
  )
    return failure(
      'unavailable',
      `${name} can't reach its service. Check this computer's internet connection, then try again.`,
    );
  return undefined;
};

export const classifyProviderFailure = (
  turn: {
    readonly provider: 'codex' | 'claude';
    readonly model: string;
    readonly stopped: string;
  },
  detail: string,
  fallback: WalkthroughFailedError = providerFailure(
    turn.provider,
    detail,
    turn.stopped,
  ),
) => {
  if (
    !LIMIT.test(detail) &&
    /invalid_request_error|invalid_json_schema|invalid schema/i.test(detail)
  )
    return providerFailure(turn.provider, detail, turn.stopped);
  if (signedOut.test(detail))
    return failure(
      'signed_out',
      'Sign in again to the selected agent CLI, then try again.',
    );
  const temporary = temporaryFailure(turn.provider, detail);
  if (temporary !== undefined) return temporary;
  if (modelRefused(detail)) return unavailableWriter(turn);
  return fallback;
};

export const logProviderFailure = (
  error: WalkthroughFailedError,
  detail = '',
) =>
  Effect.logWarning('Walkthrough provider failed', {
    kind: error.kind,
    reason: error.message,
    codes: [
      'invalid_json_schema',
      'invalid_request_error',
      'rate_limit_exceeded',
      'insufficient_quota',
    ].filter((code) => detail.includes(code)),
  });
