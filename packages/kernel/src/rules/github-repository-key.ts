export function githubRepositoryKey(repository: {
  readonly owner: string;
  readonly repo: string;
}): string {
  return `${repository.owner}/${repository.repo}`.toLowerCase();
}
