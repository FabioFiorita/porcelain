import { Schema } from 'effect';
import type { ChangeKind } from '@porcelain/kernel/models';
import { walkthroughFailureSchema } from './walkthrough.ts';

const placeDraftSchema = Schema.Struct({
  path: Schema.String,
  start: Schema.Int,
  end: Schema.optional(Schema.Int),
  side: Schema.optional(Schema.Literals(['new', 'old'])),
  label: Schema.optional(Schema.String),
});
const claimPartSchema = Schema.Struct({
  title: Schema.String,
  about: Schema.optional(Schema.String),
  ask: Schema.optional(Schema.String),
  proof: Schema.optional(Schema.String),
  files: Schema.Array(Schema.String),
});
export const claimDraftSchema = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  says: Schema.optional(Schema.String),
  ships: Schema.optional(Schema.Boolean),
  parts: Schema.Array(
    Schema.Struct({
      ...claimPartSchema.fields,
      lines: Schema.optional(Schema.Array(placeDraftSchema)),
    }),
  ),
  compare: Schema.optional(
    Schema.Array(
      Schema.Struct({
        title: Schema.String,
        before: Schema.Array(placeDraftSchema),
        now: Schema.Array(placeDraftSchema),
        note: Schema.optional(Schema.String),
      }),
    ),
  ),
  watch: Schema.optional(
    Schema.Array(
      Schema.Struct({
        title: Schema.String,
        text: Schema.String,
        lines: Schema.optional(Schema.Array(placeDraftSchema)),
      }),
    ),
  ),
});

const claimPlaceSchema = Schema.Struct({
  path: Schema.String,
  side: Schema.Literals(['new', 'old']),
  start: Schema.Int,
  end: Schema.Int,
  label: Schema.optional(Schema.String),
  patch: Schema.optional(Schema.String),
  text: Schema.optional(Schema.String),
});
const claimPlacesSchema = Schema.Array(claimPlaceSchema);

const claimFactsSchema = Schema.Struct({
  added: Schema.Int,
  deleted: Schema.Int,
  moved: Schema.Int,
  edited: Schema.Int,
  linesAdded: Schema.Int,
  linesRemoved: Schema.Int,
  uncounted: Schema.optional(Schema.Int),
});

const reviewClaimSchema = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  says: Schema.optional(Schema.String),
  ships: Schema.Boolean,
  facts: claimFactsSchema,
  parts: Schema.Array(
    Schema.Struct({
      ...claimPartSchema.fields,
      lines: claimPlacesSchema,
    }),
  ),
  compare: Schema.Array(
    Schema.Struct({
      title: Schema.String,
      before: claimPlacesSchema,
      now: claimPlacesSchema,
      note: Schema.optional(Schema.String),
    }),
  ),
  watch: Schema.Array(
    Schema.Struct({
      title: Schema.String,
      text: Schema.String,
      lines: claimPlacesSchema,
    }),
  ),
});

export const claimVerdictSchema = Schema.Struct({
  claim: Schema.String,
  verdict: Schema.Literals(['holds', 'partly', 'unproven']),
  note: Schema.String,
});
const claimCheckSchema = Schema.Union([
  Schema.Struct({ status: Schema.Literal('checking') }),
  Schema.Struct({
    status: Schema.Literal('checked'),
    checkedAt: Schema.String,
    verdicts: Schema.Array(claimVerdictSchema),
  }),
  Schema.Struct({
    status: Schema.Literal('failed'),
    failure: walkthroughFailureSchema,
  }),
]);

const overviewPageSchema = Schema.Struct({
  id: Schema.String,
  addedAt: Schema.String,
  headOid: Schema.String,
});
const overviewClaimsSchema = Schema.Struct({
  ...overviewPageSchema.fields,
  mergeBaseOid: Schema.String,
  items: Schema.Array(reviewClaimSchema),
  check: claimCheckSchema,
});
export const walkthroughOverviewSchema = Schema.Struct({
  page: Schema.optional(overviewPageSchema),
  claims: Schema.optional(overviewClaimsSchema),
});

export type OverviewPart = 'page' | 'claims';
export type ClaimDraft = typeof claimDraftSchema.Type;
export type ClaimPlaceDraft = typeof placeDraftSchema.Type;
export type ClaimPlace = typeof claimPlaceSchema.Type;
export type ClaimFacts = typeof claimFactsSchema.Type;
export type ReviewClaim = typeof reviewClaimSchema.Type;
export type ClaimVerdict = typeof claimVerdictSchema.Type;
export type ClaimCheck = typeof claimCheckSchema.Type;
export type OverviewClaims = typeof overviewClaimsSchema.Type;
export type WalkthroughOverview = typeof walkthroughOverviewSchema.Type;

export type ClaimSources = {
  readonly new: ReadonlyMap<string, string>;
  readonly old: ReadonlyMap<string, string>;
};

export type ClaimedFile = {
  readonly path: string;
  readonly oldPath: string | undefined;
  readonly status: ChangeKind;
  readonly sameContent: boolean;
  readonly patch: string | undefined;
};
