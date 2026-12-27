export type RemoteMove = {
  readonly worktreeId: string;
  readonly trackingRef: string;
  readonly from: string | undefined;
  readonly to: string;
};

export type RemoteCheck =
  | { readonly kind: 'no-remote' }
  | { readonly kind: 'up-to-date' }
  | { readonly kind: 'needs-person' }
  | { readonly kind: 'unreachable' }
  | { readonly kind: 'moved'; readonly move: RemoteMove };
