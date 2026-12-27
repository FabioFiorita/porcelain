import { Option } from 'effect';
import { Atom } from 'effect/reactivity';
import {
  changeUnsent,
  readUnsent,
  writeUnsent,
  type UnsentChange,
  type UnsentTexts,
} from '../rules/unsent.ts';

export type UnsentStorage = {
  readonly read: (environmentId: string) => string | null;
  readonly write: (environmentId: string, texts: string) => void;
  readonly remove: (environmentId: string) => void;
};

type Kept = { readonly saved: string | null; readonly texts: UnsentTexts };

export const unsentStorage = Atom.make<UnsentStorage | undefined>(
  undefined,
).pipe(Atom.keepAlive);

const kept = Atom.family((environmentId: string) => {
  const read = (storage: UnsentStorage | undefined) =>
    Option.getOrElse(
      Option.liftThrowable(() => storage?.read(environmentId) ?? null)(),
      () => null,
    );
  const write = (storage: UnsentStorage | undefined, texts: UnsentTexts) => {
    const saved = writeUnsent(texts);
    Option.liftThrowable(() =>
      saved === null
        ? storage?.remove(environmentId)
        : storage?.write(environmentId, saved),
    )();
  };
  const self: Atom.Writable<Kept, UnsentChange> = Atom.writable(
    (get): Kept => {
      const saved = read(get(unsentStorage));
      return { saved, texts: readUnsent(saved) };
    },
    (ctx, change: UnsentChange) => {
      const storage = ctx.get(unsentStorage);
      const known = ctx.get(self);
      const saved = read(storage);
      const texts = changeUnsent(
        saved === known.saved ? known.texts : readUnsent(saved),
        change,
      );
      write(storage, texts);
      ctx.setSelf({ saved: read(storage), texts });
    },
  ).pipe(Atom.keepAlive);
  return self;
});

export const unsentTexts = Atom.family((environmentId: string) =>
  Atom.writable<UnsentTexts, UnsentChange>(
    (get) => get(kept(environmentId)).texts,
    (ctx, change) => ctx.set(kept(environmentId), change),
  ),
);
