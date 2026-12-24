import {
  anchorInFile,
  followedPlace,
  type UnfinishedComment,
  type UnfinishedPlace,
} from '../rules/unfinished.ts';

type Kept = Omit<UnfinishedComment, 'id'> | undefined;

export function unfinishedBinding(
  [kept, set]: readonly [
    UnfinishedComment | undefined,
    (next: Kept | ((current: UnfinishedComment | undefined) => Kept)) => void,
  ],
  { anchor, commentId }: Omit<UnfinishedPlace, 'id'>,
  original = '',
  fileText?: string,
) {
  const at = kept?.anchor ?? anchor;
  return {
    kept: kept !== undefined,
    anchor: followedPlace(at, fileText).anchor,
    text: kept?.text ?? original,
    write: (text: string) =>
      set(
        original !== '' && text === original
          ? undefined
          : { text, anchor: anchorInFile(at, fileText), commentId },
      ),
    drop: () => set(undefined),
    dropSent: (sent: string) =>
      set((current) => (current?.text.trim() === sent ? undefined : current)),
  };
}
