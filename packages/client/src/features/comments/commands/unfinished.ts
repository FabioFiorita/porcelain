import type {
  UnfinishedComment,
  UnfinishedPlace,
} from '../rules/unfinished.ts';

type Kept = Omit<UnfinishedComment, 'id'> | undefined;

export function unfinishedBinding(
  [kept, set]: readonly [
    UnfinishedComment | undefined,
    (next: Kept | ((current: UnfinishedComment | undefined) => Kept)) => void,
  ],
  { anchor, commentId }: Omit<UnfinishedPlace, 'id'>,
  original = '',
) {
  return {
    kept: kept !== undefined,
    anchor: kept?.anchor ?? anchor,
    text: kept?.text ?? original,
    write: (text: string) =>
      set(
        original !== '' && text === original
          ? undefined
          : { text, anchor: kept?.anchor ?? anchor, commentId },
      ),
    drop: () => set(undefined),
    dropSent: (sent: string) =>
      set((current) => (current?.text.trim() === sent ? undefined : current)),
  };
}
