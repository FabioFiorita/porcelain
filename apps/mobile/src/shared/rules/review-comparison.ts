export type ReviewComparison =
  | { readonly kind: 'worktree' }
  | { readonly kind: 'branch'; readonly base?: string | undefined };
