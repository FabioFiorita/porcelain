import { Schema } from 'effect';
import {
  claudeEffortSchema,
  type WalkthroughModel,
  type WalkthroughWriterChoice,
} from '../models/walkthrough.ts';
const isClaudeEffort = Schema.is(claudeEffortSchema);
export const builtInWalkthroughWriter: WalkthroughWriterChoice = {
  provider: 'claude',
  model: 'opus',
  effort: 'medium',
};

export function unsupportedWalkthroughEffortMessage(
  label: string,
  effort: string,
) {
  return `${label} doesn't support ${effort} effort.`;
}

export function walkthroughWriterAvailability(
  writer: WalkthroughWriterChoice,
  models: readonly WalkthroughModel[],
) {
  const offered = models.filter(
    (model) =>
      model.profile === writer.profile && model.provider === writer.provider,
  );
  const alias = claudeAliasFamily(writer);
  const model =
    offered.find((model) => model.model === writer.model) ??
    offered.find((model) => alias !== undefined && model.family === alias);
  if (!model) return { kind: 'missing-model' } as const;
  return {
    kind: model.efforts.includes(writer.effort)
      ? 'ready'
      : 'unsupported-effort',
    model,
  } as const;
}

export function unsupportedWalkthroughEffort(
  writer: WalkthroughWriterChoice,
  models: readonly WalkthroughModel[],
) {
  const availability = walkthroughWriterAvailability(writer, models);
  if (availability.kind === 'unsupported-effort')
    return {
      label: availability.model.label,
      effort: writer.effort,
    };
}

const familyName = (family: string | undefined) =>
  family && `${family.charAt(0).toUpperCase()}${family.slice(1)}`;

export function codexModelFamily(slug: string) {
  return familyName(/^gpt-\d+(?:\.\d+)*-([a-z]+)$/.exec(slug)?.[1]);
}

export function claudeModelFamily(slug: string) {
  return familyName(/(?:^|\.)claude-([a-z]+)-/.exec(slug)?.[1]);
}

export function claudeAliasFamily(
  writer: Pick<WalkthroughWriterChoice, 'provider' | 'model'>,
) {
  return writer.provider === 'claude' &&
    /^(?:opus|sonnet|haiku)$/.test(writer.model)
    ? familyName(writer.model)
    : undefined;
}

export const followedWalkthroughFamily = (writer: WalkthroughWriterChoice) =>
  writer.latest ?? claudeAliasFamily(writer);

export function latestWalkthroughWriter(
  writer: WalkthroughWriterChoice,
  models: readonly WalkthroughModel[],
): WalkthroughWriterChoice {
  const latest = followedWalkthroughFamily(writer);
  if (latest === undefined) return writer;
  const newest = models.find(
    (model) =>
      model.profile === writer.profile &&
      model.provider === writer.provider &&
      model.family === latest,
  );
  if (!newest) return writer;
  const effort = newest.efforts.includes(writer.effort)
    ? writer.effort
    : newest.defaultEffort;
  return newest.provider === 'claude'
    ? {
        provider: 'claude',
        model: newest.model,
        effort: isClaudeEffort(effort) ? effort : 'high',
        latest,
        profile: writer.profile,
      }
    : {
        provider: 'codex',
        model: newest.model,
        effort,
        latest,
        profile: writer.profile,
      };
}

export const notForReview = (title: string) =>
  /\bnot for review\b/i.test(title);

export const FROM_PORCELAIN =
  '[Porcelain wrote this message, not the developer.]';
