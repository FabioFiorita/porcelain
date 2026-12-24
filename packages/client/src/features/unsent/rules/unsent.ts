import * as Schema from 'effect/Schema';

const unsentTextSchema = Schema.Struct({
  text: Schema.String,
  about: Schema.optionalKey(Schema.Unknown),
});
export type UnsentText = typeof unsentTextSchema.Type;
export type UnsentTexts = Readonly<Record<string, UnsentText>>;
export type UnsentChange = Readonly<Record<string, UnsentText | undefined>>;

const savedSchema = Schema.fromJsonString(
  Schema.Record(Schema.String, unsentTextSchema),
);
const decode = Schema.decodeUnknownOption(savedSchema);
const encode = Schema.encodeSync(savedSchema);

export function readUnsent(saved: string | null): UnsentTexts {
  const decoded = decode(saved);
  return decoded._tag === 'Some' ? decoded.value : {};
}

export function writeUnsent(texts: UnsentTexts): string | null {
  const written = Object.entries(texts).filter(
    ([, { text }]) => text.trim() !== '',
  );
  return written.length === 0 ? null : encode(Object.fromEntries(written));
}

export function changeUnsent(
  texts: UnsentTexts,
  change: UnsentChange,
): UnsentTexts {
  return Object.fromEntries(
    Object.entries({ ...texts, ...change }).flatMap(([key, entry]) =>
      entry === undefined ? [] : [[key, entry]],
    ),
  );
}
