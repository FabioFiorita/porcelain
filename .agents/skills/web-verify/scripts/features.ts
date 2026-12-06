import { createRequire } from 'node:module';
import { join } from 'node:path';
import { Schema } from 'effect';

export const webFeatureIndex = 'apps/web/features.ts';
const feature = Schema.Struct({
  shell: Schema.optional(Schema.Literal('desktop')),
  tests: Schema.NonEmptyArray(Schema.NonEmptyString),
  api: Schema.Array(Schema.String),
});
const index = Schema.Struct({
  features: Schema.Record(Schema.String, Schema.Record(Schema.String, feature)),
});
export type WebPages = typeof index.Type.features;

export function webPages(root: string): WebPages {
  const loaded: unknown = createRequire(import.meta.url)(
    join(root, webFeatureIndex),
  );
  return Schema.decodeUnknownSync(index)(loaded).features;
}

export function webFeatures(root: string) {
  return Object.entries(webPages(root)).flatMap(([route, page]) =>
    Object.entries(page).map(([name, entry]) => ({ ...entry, name, route })),
  );
}
