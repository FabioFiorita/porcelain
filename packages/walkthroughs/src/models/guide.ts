import { Schema } from 'effect';

const noteSchema = Schema.Struct({
  line: Schema.Int,
  title: Schema.String,
  body: Schema.String,
});
const draftExcerptSchema = Schema.Struct({
  path: Schema.String,
  side: Schema.Literals(['new', 'old']),
  start: Schema.Int,
  end: Schema.Int,
  caption: Schema.String,
  notes: Schema.Array(noteSchema),
});
const decisionSchema = Schema.Struct({
  question: Schema.String,
  options: Schema.Array(
    Schema.Struct({
      label: Schema.String,
      effect: Schema.String,
      implemented: Schema.Boolean,
    }),
  ),
});
const attentionSchema = Schema.Struct({
  kind: Schema.Literals([
    'security',
    'data',
    'compatibility',
    'cost',
    'behavior',
  ]),
  note: Schema.String,
});
const pictureSchema = Schema.Struct({
  assetId: Schema.String,
  label: Schema.String,
  shows: Schema.String,
});
const filesSchema = Schema.Struct({
  note: Schema.String,
  paths: Schema.Array(Schema.String),
});
const stopSchema = Schema.Struct({
  title: Schema.String,
  summary: Schema.String,
  pictures: Schema.Array(pictureSchema),
  files: Schema.Array(filesSchema),
});

export const walkthroughDraftSchema = Schema.Struct({
  title: Schema.String,
  summary: Schema.String,
  stops: Schema.Array(
    Schema.Struct({
      ...stopSchema.fields,
      attention: Schema.NullOr(
        Schema.Struct({
          ...attentionSchema.fields,
          decision: Schema.NullOr(decisionSchema),
        }),
      ),
      excerpts: Schema.Array(draftExcerptSchema),
    }),
  ),
});

export const walkthroughVersionSchema = Schema.Literal(2);
const walkthroughFactSchema = Schema.Struct({
  title: Schema.String,
  text: Schema.String,
});
const walkthroughSidesSchema = Schema.Struct({
  before: Schema.String,
  now: Schema.String,
});
const walkthroughChangeSchema = Schema.Struct({
  ...walkthroughSidesSchema.fields,
  example: Schema.optional(Schema.String),
  nothingChanges: Schema.optional(Schema.String),
  pictures: Schema.optional(
    Schema.Struct({ before: pictureSchema, now: pictureSchema }),
  ),
});
export const walkthroughContentSchema = Schema.Struct({
  version: walkthroughVersionSchema,
  title: Schema.String,
  summary: Schema.String,
  change: Schema.optional(walkthroughChangeSchema),
  rest: Schema.optional(Schema.Array(filesSchema)),
  facts: Schema.Array(walkthroughFactSchema),
  stops: Schema.Array(
    Schema.Struct({
      ...stopSchema.fields,
      sides: Schema.optional(walkthroughSidesSchema),
      attention: Schema.optional(
        Schema.Struct({
          ...attentionSchema.fields,
          decision: Schema.optional(decisionSchema),
        }),
      ),
      excerpts: Schema.Array(
        Schema.Struct({
          ...draftExcerptSchema.fields,
          patch: Schema.String,
          old: Schema.optional(
            Schema.Struct({ path: Schema.String, patch: Schema.String }),
          ),
        }),
      ),
    }),
  ),
});
export type WalkthroughDraft = typeof walkthroughDraftSchema.Type;
export type WalkthroughContent = typeof walkthroughContentSchema.Type;
export type WalkthroughStop = WalkthroughContent['stops'][number];
export type WalkthroughExcerpt = WalkthroughStop['excerpts'][number];
export type WalkthroughChange = typeof walkthroughChangeSchema.Type;
export type WalkthroughFact = typeof walkthroughFactSchema.Type;
