import { Atom, type AsyncResult } from 'effect/reactivity';
import type { RuntimeConnection } from '../../../shared/api/connection.ts';
import {
  commandView,
  settledFailure,
} from '../../../shared/api/command-view.ts';
import { connectionErrorMessage } from '../../access/rules/connection-error-message.ts';
import { removeProject, renameProject } from './projects.ts';

export type ProjectChange = {
  readonly pending: boolean;
  readonly failure: string | undefined;
};

const changeOf = (
  result: AsyncResult.AsyncResult<unknown, unknown>,
): ProjectChange => ({
  pending: result.waiting,
  failure: settledFailure(result, connectionErrorMessage),
});

export const projectRename = Atom.family((connection: RuntimeConnection) =>
  commandView(renameProject(connection), changeOf),
);

export const projectRemoval = Atom.family((connection: RuntimeConnection) =>
  commandView(removeProject(connection), changeOf),
);
