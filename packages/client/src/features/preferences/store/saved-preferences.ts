import { appearanceSchema } from '../rules/preferences.ts';
import * as Option from 'effect/Option';
import * as Schema from 'effect/Schema';
import * as SchemaTransformation from 'effect/SchemaTransformation';
import { COMMIT_MODEL_LENGTH } from '@porcelain/contracts/shared';
const fields = Schema.Struct({
  commitModel: Schema.String.check(Schema.isMaxLength(COMMIT_MODEL_LENGTH)),
  appearance: appearanceSchema,
  diffStyle: Schema.Literals(['unified', 'split']),
  lineOverflow: Schema.Literals(['scroll', 'wrap']),
  codeSize: Schema.Literals(['small', 'default', 'large']),
  whitespace: Schema.Literals(['show', 'hide']),
  documentsDefault: Schema.Literals(['rendered', 'source']),
  projectOrder: Schema.Array(Schema.String),
  notifyWalkthroughReady: Schema.Boolean,
});
export type Preferences = typeof fields.Type;
export type PreferenceChange = Partial<Preferences>;
export const defaultPreferences: Preferences = {
  commitModel: '',
  appearance: 'system',
  diffStyle: 'unified',
  lineOverflow: 'scroll',
  codeSize: 'default',
  whitespace: 'show',
  documentsDefault: 'rendered',
  projectOrder: [],
  notifyWalkthroughReady: false,
};
function savedField<S extends Schema.ConstraintDecoder<unknown>>(
  schema: S,
  value: unknown,
  fallback: S['Type'],
): S['Type'] {
  return Option.getOrElse(
    Schema.decodeUnknownOption(schema)(value),
    () => fallback,
  );
}
export function preferencesSchemaWith(fallback: Preferences) {
  return Schema.Unknown.pipe(
    Schema.decodeTo(
      fields,
      SchemaTransformation.transform({
        decode: (value) => {
          const saved = Option.getOrElse(
            Schema.decodeUnknownOption(
              Schema.Record(Schema.String, Schema.Unknown),
            )(value),
            (): Record<string, unknown> => ({}),
          );
          const { fields: field } = fields;
          return {
            commitModel: savedField(
              field.commitModel,
              saved.commitModel,
              fallback.commitModel,
            ),
            appearance: savedField(
              field.appearance,
              saved.appearance,
              fallback.appearance,
            ),
            diffStyle: savedField(
              field.diffStyle,
              saved.diffStyle,
              fallback.diffStyle,
            ),
            lineOverflow: savedField(
              field.lineOverflow,
              saved.lineOverflow,
              fallback.lineOverflow,
            ),
            codeSize: savedField(
              field.codeSize,
              saved.codeSize,
              fallback.codeSize,
            ),
            whitespace: savedField(
              field.whitespace,
              saved.whitespace,
              fallback.whitespace,
            ),
            documentsDefault: savedField(
              field.documentsDefault,
              saved.documentsDefault,
              fallback.documentsDefault,
            ),
            projectOrder: savedField(
              field.projectOrder,
              saved.projectOrder,
              fallback.projectOrder,
            ),
            notifyWalkthroughReady: savedField(
              field.notifyWalkthroughReady,
              saved.notifyWalkthroughReady,
              fallback.notifyWalkthroughReady,
            ),
          };
        },
        encode: (preferences) => preferences,
      }),
    ),
  );
}
export const preferencesSchema = preferencesSchemaWith(defaultPreferences);
export function readPreferences(
  value: string | null,
  unsaved: Preferences = defaultPreferences,
): Preferences {
  return value === null
    ? unsaved
    : Option.getOrElse(
        Schema.decodeUnknownOption(Schema.fromJsonString(preferencesSchema))(
          value,
        ),
        () => unsaved,
      );
}
