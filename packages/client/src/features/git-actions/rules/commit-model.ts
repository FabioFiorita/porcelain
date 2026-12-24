import type { CommitModel } from './git-action.ts';

export function groupedCommitModels(models: readonly CommitModel[]) {
  const groups = new Map<string, CommitModel[]>();
  for (const model of models) {
    const provider = model.id.split(':')[0] || model.id;
    const entries = groups.get(provider) ?? [];
    entries.push(model);
    groups.set(provider, entries);
  }
  return [...groups.entries()];
}

const FIRST_CHOICES = [
  /^codex:(?:.*-)?luna(?:-|:|$)/,
  /^claude:haiku(:|$)/,
  /^claude:sonnet(:|$)/,
];

export function resolveCommitModel(
  models: readonly CommitModel[] | undefined,
  preferred: string,
  writer: string | undefined,
): string | undefined {
  const explicit = models?.filter((model) => !model.id.endsWith(':default'));
  const first = (choices: readonly CommitModel[] | undefined) =>
    FIRST_CHOICES.flatMap(
      (choice) => choices?.find((model) => choice.test(model.id)) ?? [],
    )[0]?.id;
  return (
    explicit?.find((model) => model.id === preferred)?.id ??
    first(explicit?.filter((model) => model.id.startsWith(`${writer}:`))) ??
    first(explicit)
  );
}
