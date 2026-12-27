import { Effect, Schema } from 'effect';
import { runCommand } from '@porcelain/process';
import {
  claudeEffortSchema,
  type WalkthroughModel,
} from '@porcelain/walkthroughs/models';
import { claudeModelFamily } from '@porcelain/walkthroughs/rules';
import type { AgentLimits } from '../../commit-planning/dtos/agent-limits.ts';

const LIST_DEADLINE_MS = 25_000;
const isEffort = Schema.is(claudeEffortSchema);
const isModelId = (id: string) => /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(id);
const decodeLine = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({
      type: Schema.Literal('control_response'),
      response: Schema.Struct({
        response: Schema.Struct({
          models: Schema.Array(
            Schema.Struct({
              value: Schema.String,
              resolvedModel: Schema.optional(Schema.String),
              displayName: Schema.String,
              supportedEffortLevels: Schema.optional(
                Schema.Array(Schema.String),
              ),
            }),
          ),
        }),
      }),
    }),
  ),
);

export const fallbackClaudeModels: readonly WalkthroughModel[] = [
  { model: 'opus', label: 'Opus', family: 'Opus' },
  { model: 'claude-opus-5-5', label: 'Opus 5.5', family: 'Opus' },
  { model: 'sonnet', label: 'Sonnet', family: 'Sonnet' },
  { model: 'haiku', label: 'Haiku', family: 'Haiku' },
].map((entry) => ({
  ...entry,
  provider: 'claude',
  efforts: claudeEffortSchema.literals,
  defaultEffort: 'high',
}));

export const readClaudeModels = Effect.fn('Agents.readClaudeModels')(function* (
  command: string,
  env: NodeJS.ProcessEnv,
  limits: AgentLimits,
) {
  const result = yield* runCommand({
    command,
    env,
    args: [
      '--print',
      '--verbose',
      '--safe-mode',
      '--strict-mcp-config',
      '--no-session-persistence',
      '--input-format',
      'stream-json',
      '--output-format',
      'stream-json',
    ],
    stdin: `${JSON.stringify({
      type: 'control_request',
      request_id: 'models',
      request: { subtype: 'initialize' },
    })}\n`,
    maxBytes: limits.claudeOutputBytes,
    timeoutMs: Math.min(limits.processDeadlineMs, LIST_DEADLINE_MS),
    processGroup: limits.processGroup,
  });
  const models = new Map<string, WalkthroughModel>();
  for (const line of result.stdout.toString('utf8').split('\n')) {
    const answer = decodeLine(line);
    if (answer._tag === 'None') continue;
    for (const entry of answer.value.response.response.models) {
      if (entry.value === 'default') continue;
      const id = [entry.resolvedModel, entry.value]
        .map((name) => name?.replace(/\[[^\]]*\]$/, ''))
        .find((name) => name !== undefined && isModelId(name));
      if (id === undefined || models.has(id)) continue;
      const efforts = (entry.supportedEffortLevels ?? []).filter(isEffort);
      models.set(id, {
        provider: 'claude',
        model: id,
        label: entry.displayName,
        family: claudeModelFamily(entry.resolvedModel ?? entry.value),
        efforts,
        defaultEffort: efforts.includes('high')
          ? 'high'
          : (efforts[0] ?? 'high'),
      });
    }
  }
  if (models.size === 0)
    return yield* Effect.fail('The Claude CLI did not list its models.');
  return [...models.values()];
});
