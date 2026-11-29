import { Schema } from 'effect';

const repositorySegmentSchema = Schema.String.check(
  Schema.isPattern(/^[^/]+$/),
);
export const githubRepositorySchema = Schema.Struct({
  owner: repositorySegmentSchema,
  repo: repositorySegmentSchema,
});
