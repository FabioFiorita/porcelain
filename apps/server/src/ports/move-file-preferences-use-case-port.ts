import { type ProjectNotFoundError } from '@porcelain/projects/errors';
import { type MoveFilePreferencesInput } from '@porcelain/projects/models';
import { type Effect, Context } from 'effect';

export interface MoveFilePreferencesUseCasePort {
  execute(
    input: MoveFilePreferencesInput,
  ): Effect.Effect<void, ProjectNotFoundError>;
}

export const MoveFilePreferencesUseCasePort = Context.Service<
  '@porcelain/server/MoveFilePreferencesUseCasePort',
  MoveFilePreferencesUseCasePort
>('@porcelain/server/MoveFilePreferencesUseCasePort');
