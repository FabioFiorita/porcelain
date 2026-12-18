import { Cause, Redacted } from 'effect';
import type { FailureReport } from '../ports/logger.ts';

export function failureFields(input: FailureReport) {
  const { error, ...fields } = input;
  return {
    ...fields,
    ...(input.kind === 'request' ? { url: Redacted.make(input.url) } : {}),
    error: {
      name: error instanceof Error ? error.name : typeof error,
      details: Cause.pretty(Cause.die(error)),
    },
  };
}

const sensitiveField =
  /^(?:authorization|cookie|set-cookie|credential|password|secret|token|code|ticket|cause|url)$/i;
const credentialTokens =
  /\b(?:pc[ptd]_|gh[pousr]_|github_pat_)[A-Za-z0-9_-]+|(?<=\b(?:bearer|basic) )[A-Za-z0-9+/=._~-]+|(?<=:\/\/)[^\s/]+(?=@)|(?<=[?&#](?:c|code|ticket|token)=)[^\s&#"']+/gi;

export function redactedLogValue(
  value: unknown,
  ancestors: WeakSet<object> = new WeakSet(),
): unknown {
  if (Redacted.isRedacted(value)) return '<redacted>';
  if (typeof value === 'string')
    return value.replace(credentialTokens, '<redacted>');
  if (value !== null && typeof value === 'object') {
    if (ancestors.has(value)) return '[Circular]';
    ancestors.add(value);
    try {
      return Array.isArray(value)
        ? value.map((field) => redactedLogValue(field, ancestors))
        : redactedFields(value, ancestors);
    } finally {
      ancestors.delete(value);
    }
  }
  return value;
}

export function redactedFields(
  fields: object,
  ancestors: WeakSet<object> = new WeakSet(),
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(fields).map(([key, field]) => [
      key,
      sensitiveField.test(key) && field !== undefined && field !== null
        ? '<redacted>'
        : redactedLogValue(field, ancestors),
    ]),
  );
}
