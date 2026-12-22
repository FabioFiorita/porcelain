import {
  unsupportedWalkthroughEffortMessage,
  walkthroughWriterAvailability,
} from '@porcelain/walkthroughs/rules';
import { randomUUID } from 'node:crypto';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Clock, Effect, Layer, Schema } from 'effect';
import {
  WalkthroughModelReader,
  WalkthroughWriter,
} from '@porcelain/walkthroughs/ports';
import { openWalkthroughMcp } from './walkthrough-mcp.ts';
import type { ReadProfiles } from '../shared/commands/provider-profile.ts';
import type { WalkthroughWriterChoice } from '@porcelain/walkthroughs/models';
import { WalkthroughFailedError } from '@porcelain/walkthroughs/errors';
import type { ProcessGroupLimits } from '@porcelain/process';
import { agentTurns, type AgentTurnWording } from './agent-turn.ts';
import { failure, unavailableWriter } from './provider-failure.ts';
import {
  answerPrompts,
  claudeWritingSchema,
  codexWritingSchema,
  decodeClaudeWriting,
  firstPassSchema,
  writingPrompts,
} from './writing-prompts.ts';

const WRITING: AgentTurnWording = {
  timedOut: 'The walkthrough writer timed out after 20 minutes.',
  idle: 'The walkthrough writer stopped responding: it showed no activity for 5 minutes.',
  stopped: 'The selected agent CLI stopped before finishing the walkthrough.',
  unusable: 'The writer returned an unusable response.',
};
const ANSWERING: AgentTurnWording = {
  timedOut: 'The agent took longer than 5 minutes to answer. Ask again.',
  idle: 'The agent stopped responding. Ask again.',
  stopped: 'The selected agent CLI stopped before answering. Ask again.',
  unusable: 'The agent returned an unusable answer. Ask again.',
};
const ANSWER_DEADLINE_MS = 5 * 60 * 1000;
const IDLE_LIMIT_MS = 5 * 60 * 1000;
const MAX_ANSWER_LENGTH = 8000;
const temporaryFolder = Effect.acquireRelease(
  Effect.tryPromise(() => mkdtemp(join(tmpdir(), 'porcelain-walkthrough-'))),
  (path) => Effect.promise(() => rm(path, { recursive: true, force: true })),
);
const usableAnswer = Effect.fnUntraced(function* (output: unknown) {
  const text = typeof output === 'string' ? output.trim() : '';
  if (text === '' || text.length > MAX_ANSWER_LENGTH)
    return yield* failure('unusable_output', ANSWERING.unusable);
  return text;
});
export const cliWalkthroughWriterLayer = (options: {
  processGroup: ProcessGroupLimits;
  command?: string;
  profiles?: ReadProfiles;
  deadlineMs?: number;
  answerDeadlineMs?: number;
  idleMs?: number;
}) =>
  Layer.effect(
    WalkthroughWriter,
    Effect.gen(function* () {
      const turns = yield* agentTurns(options);
      const models = yield* WalkthroughModelReader;
      const validate = Effect.fn('WalkthroughWriter.validate')(function* (
        writer: WalkthroughWriterChoice,
      ) {
        const availability = walkthroughWriterAvailability(
          writer,
          yield* models.read(writer.profile),
        );
        if (availability.kind === 'missing-model')
          return yield* unavailableWriter(writer);
        if (availability.kind === 'unsupported-effort')
          return yield* failure(
            'other',
            `${unsupportedWalkthroughEffortMessage(availability.model.label, writer.effort)} Choose a supported effort in walkthrough settings.`,
          );
        if (!writer.profile) return undefined;
        const profile = (yield* (
          options.profiles?.() ?? Effect.succeed([])
        )).find(
          (entry) =>
            entry.id === writer.profile && entry.provider === writer.provider,
        );
        if (!profile) return yield* unavailableWriter(writer);
        return profile;
      });
      return WalkthroughWriter.of({
        write: Effect.fn('WalkthroughWriter.write')(
          function* (input) {
            const profile = yield* validate(input.run.writer);
            const started = yield* Clock.currentTimeMillis;
            const folder = yield* temporaryFolder;
            const images: string[] = [];
            for (const asset of input.evidence.assets) {
              const path = join(
                folder,
                `${asset.id}.${asset.mediaType.split('/')[1] ?? 'png'}`,
              );
              yield* Effect.tryPromise(() => writeFile(path, asset.bytes));
              images.push(path);
            }
            const prompts = writingPrompts(
              input,
              input.evidence,
              input.transcript,
              input.evidence.assets
                .map(
                  (asset, index) =>
                    `- assetId ${asset.id}, file ${images[index]}: ${asset.caption}`,
                )
                .join('\n'),
            );
            const { provider, model, effort } = input.run.writer;
            let sessionId = input.run.sessionId ?? randomUUID();
            let costUsd: number | undefined = undefined;
            let answer: unknown;
            const mcp =
              provider === 'codex' ? yield* openWalkthroughMcp() : undefined;
            const writingSchema =
              provider === 'codex' ? codexWritingSchema : claudeWritingSchema;
            for (let pass = 0; pass < 2; pass++) {
              if (provider === 'claude') yield* input.recordSession(sessionId);
              const resumed =
                pass === 1 ||
                (provider === 'claude' && input.run.sessionId !== undefined);
              const turn = yield* turns.run({
                profile,
                provider,
                model,
                effort,
                worktreePath: input.worktreePath,
                folder,
                session: { kind: resumed ? 'resume' : 'new', id: sessionId },
                label: String(pass),
                schema: pass === 0 ? firstPassSchema : writingSchema,
                walkthroughMcp: pass === 1 ? mcp : undefined,
                images,
                prompt: pass === 0 ? prompts.first : prompts.second,
                timeoutMs: options.deadlineMs ?? 20 * 60 * 1000,
                idleMs: options.idleMs ?? IDLE_LIMIT_MS,
                onActivity: input.reportActivity,
                wording: WRITING,
              });
              sessionId = turn.sessionId;
              if (turn.costUsd !== undefined)
                costUsd = (costUsd ?? 0) + turn.costUsd;
              answer = turn.output;
              yield* input.recordSession(sessionId);
              if (pass === 0)
                yield* Schema.decodeUnknownEffect(
                  provider === 'codex'
                    ? Schema.toCodecJson(firstPassSchema)
                    : firstPassSchema,
                )(answer);
            }
            const content =
              mcp === undefined
                ? yield* decodeClaudeWriting(answer)
                : yield* Schema.decodeUnknownEffect(
                    Schema.toCodecJson(codexWritingSchema),
                  )(answer).pipe(
                    Effect.map(({ stops, ...prose }) => ({
                      ...prose,
                      stops: stops.map(({ blockIds, ...stop }) => ({
                        ...stop,
                        blocks: mcp.resolveBlocks(blockIds),
                      })),
                    })),
                  );
            return {
              content: {
                ...content,
                growth: [],
                onlyInTranscript: [],
                version: 1 as const,
              },
              sessionId,
              durationMs: (yield* Clock.currentTimeMillis) - started,
              costUsd,
            };
          },
          Effect.scoped,
          Effect.mapError((error) =>
            error instanceof WalkthroughFailedError
              ? error
              : failure(
                  'unusable_output',
                  'The writer could not produce a usable walkthrough.',
                ),
          ),
        ),
        answer: Effect.fn('WalkthroughWriter.answer')(
          function* (input) {
            const profile = yield* validate(input.run.writer);
            const started = yield* Clock.currentTimeMillis;
            const folder = yield* temporaryFolder;
            const deadline = options.answerDeadlineMs ?? ANSWER_DEADLINE_MS;
            const prompts = answerPrompts(input);
            const { provider, model, effort } = input.run.writer;
            const ask = (
              session: { kind: 'new' | 'resume'; id: string },
              prompt: string,
              timeoutMs: number,
              label: string,
            ) =>
              turns
                .run({
                  profile,
                  provider,
                  model,
                  effort,
                  worktreePath: input.worktreePath,
                  folder,
                  session,
                  label,
                  schema: undefined,
                  images: [],
                  prompt,
                  timeoutMs,
                  idleMs: options.idleMs ?? IDLE_LIMIT_MS,
                  wording: ANSWERING,
                })
                .pipe(
                  Effect.flatMap((turn) =>
                    usableAnswer(turn.output).pipe(
                      Effect.map((text) => ({ ...turn, text })),
                    ),
                  ),
                );
            const finish = (turn: {
              sessionId: string;
              costUsd: number | undefined;
              text: string;
            }) =>
              Clock.currentTimeMillis.pipe(
                Effect.map((now) => ({
                  text: turn.text,
                  sessionId: turn.sessionId,
                  durationMs: now - started,
                  costUsd: turn.costUsd,
                })),
              );
            if (input.run.sessionId !== undefined) {
              const resumed = yield* ask(
                { kind: 'resume', id: input.run.sessionId },
                prompts.resume,
                deadline,
                'resume',
              ).pipe(Effect.result);
              if (resumed._tag === 'Success')
                return yield* finish(resumed.success);
              if (
                resumed.failure instanceof WalkthroughFailedError &&
                !['other', 'unusable_output'].includes(resumed.failure.kind)
              )
                return yield* resumed.failure;
            }
            const elapsed = (yield* Clock.currentTimeMillis) - started;
            return yield* finish(
              yield* ask(
                { kind: 'new', id: randomUUID() },
                prompts.fresh,
                Math.max(deadline - elapsed, 1000),
                'fresh',
              ),
            );
          },
          Effect.scoped,
          Effect.mapError((error) =>
            error instanceof WalkthroughFailedError
              ? error
              : failure('other', ANSWERING.stopped),
          ),
        ),
      });
    }),
  );

export { installedWalkthroughModelReaderLayer } from './installed-walkthrough-model-reader.ts';
