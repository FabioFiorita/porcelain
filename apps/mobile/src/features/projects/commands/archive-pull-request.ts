import { useAtom, useAtomValue } from '@effect/atom-react';
import { Effect } from 'effect';
import { Atom } from 'effect/reactivity';
import {
  archivePullRequest,
  ProjectSelectionCommands,
  pullRequestArchive,
} from '@porcelain/client/projects';
import type { ArchivePullRequestRequest } from '@porcelain/contracts/projects';
import type { RuntimeConnection } from '@porcelain/client/transport';
import { clientRuntime } from '../../../shared/application/store';
import { useWriteAllowed } from '../../access';
const command = Atom.family(
  (input: {
    connection: RuntimeConnection;
    number: number;
    projectId: string;
    mainWorktreeId: string;
  }) =>
    clientRuntime.fn((payload: ArchivePullRequestRequest, get) =>
      Effect.gen(function* () {
        if (payload.confirmation) {
          const selection = yield* ProjectSelectionCommands;
          yield* selection.execute({
            kind: 'workspace',
            environmentId: input.connection.environmentId,
            projectId: input.projectId,
            worktreeId: input.mainWorktreeId,
          });
        }
        return yield* get.setResult(
          archivePullRequest({
            connection: input.connection,
            projectId: input.projectId,
            number: input.number,
          }),
          payload,
        );
      }),
    ),
);
export function useArchivePullRequest(input: {
  connection: RuntimeConnection;
  number: number;
  projectId: string;
  mainWorktreeId: string;
}) {
  const [result, run] = useAtom(command(input), { mode: 'promise' });
  const allowed = useWriteAllowed(input.connection.environmentId);
  const submit = async (
    payload: ArchivePullRequestRequest,
    onArchived?: () => void,
  ) => {
    if (!allowed()) return undefined;
    let answer;
    try {
      answer = await run(payload);
    } catch {
      return undefined;
    }
    if (answer.archived && onArchived) onArchived();
    return answer;
  };
  return {
    result,
    archive: useAtomValue(pullRequestArchive(input)),
    submit,
    prepare: (
      cleanup: ArchivePullRequestRequest['cleanup'],
      repository: ArchivePullRequestRequest['repository'],
      onStart: () => void,
    ) => {
      if (!allowed()) return;
      onStart();
      void submit({ cleanup, repository });
    },
  };
}
