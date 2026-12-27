import { Atom } from 'effect/reactivity';
import type {
  RuntimeConnection,
  WorktreeScope,
} from '../../../shared/api/connection.ts';
import { selectionPath } from '../rules/diff-batches.ts';
import {
  selectionKey,
  type ChangeSelection,
  type DiffContent,
  type ExpectedFile,
} from '../rules/changes.ts';

export const keptDiffs = Atom.family(
  (_: {
    connection: RuntimeConnection;
    scope: WorktreeScope;
    hideWhitespace: boolean;
  }) => new Map<string, { fingerprint: string; content: DiffContent }>(),
);

type KeptDiffs = ReturnType<typeof keptDiffs>;

export function splitKeptDiffs(
  kept: KeptDiffs,
  expectedFiles: readonly ExpectedFile[],
  selections: readonly ChangeSelection[],
) {
  const fingerprints = new Map(
    expectedFiles.map((file) => [file.path, file.fingerprint]),
  );
  const contents = new Map<string, DiffContent>();
  const changed = new Set<string>();
  for (const selection of selections) {
    const key = selectionKey(selection);
    const found = kept.get(key);
    const path = selectionPath(selection);
    if (found && found.fingerprint === fingerprints.get(path))
      contents.set(key, found.content);
    else changed.add(path);
  }
  return {
    contents,
    expectedFiles: expectedFiles.filter((file) => changed.has(file.path)),
    selections: selections.filter((selection) =>
      changed.has(selectionPath(selection)),
    ),
  };
}

export function keepDiffs(
  kept: KeptDiffs,
  expectedFiles: readonly ExpectedFile[],
  selections: readonly ChangeSelection[],
  contents: ReadonlyMap<string, DiffContent>,
) {
  const fingerprints = new Map(
    expectedFiles.map((file) => [file.path, file.fingerprint]),
  );
  for (const selection of selections) {
    const key = selectionKey(selection);
    const content = contents.get(key);
    const fingerprint = fingerprints.get(selectionPath(selection));
    if (
      fingerprint &&
      content &&
      (content.kind !== 'omitted' || content.reason === 'only-whitespace')
    )
      kept.set(key, { fingerprint, content });
    else kept.delete(key);
  }
}
