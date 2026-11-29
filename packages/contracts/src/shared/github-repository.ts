import { Schema } from 'effect';

const repositorySegmentSchema = Schema.String.check(
  Schema.isPattern(/^[^/]+$/),
);
export const githubRepositorySchema = Schema.Struct({
  owner: repositorySegmentSchema,
  repo: repositorySegmentSchema,
});

export { githubRepositoryKey } from '@porcelain/kernel/github-repository-key';
