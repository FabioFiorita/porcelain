import { Atom } from 'effect/reactivity';
import type { WorktreeSelection } from '../../../shared/api/connection.ts';
import { clientWorktreeRead } from '../../../shared/api/worktree-read.ts';

export const searchWorktreeText = Atom.family(
  ({ text, ...selection }: WorktreeSelection & { text: string }) =>
    clientWorktreeRead(
      selection,
      ['text-search', text],
      (api) =>
        api.files.searchText({
          params: { worktreeId: selection.scope.worktreeId },
          query: { text },
        }),
      (answer) => answer.worktreeId === selection.scope.worktreeId,
    ),
);
