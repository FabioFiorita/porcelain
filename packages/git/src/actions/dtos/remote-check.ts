export type RemoteMove = {
  readonly trackingRef: string;
  readonly from: string | null;
  readonly to: string;
};

export type RemoteCheck =
  | { readonly kind: 'no-remote' }
  | { readonly kind: 'up-to-date' }
  | { readonly kind: 'needs-person' }
  | { readonly kind: 'unreachable' }
  | ({ readonly kind: 'moved' } & RemoteMove);
