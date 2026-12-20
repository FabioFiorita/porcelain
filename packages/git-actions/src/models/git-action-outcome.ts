import { Schema } from 'effect';

const gitActionReasonSchema = Schema.Union([
  Schema.Literal('CHANGED_SINCE_LOOKED'),
  Schema.Literal('STALE_PREPARATION'),
  Schema.Literal('REQUEST_MISMATCH'),
  Schema.Literal('CHECKOUT_BUSY'),
  Schema.Literal('UNSUPPORTED_CONFIGURATION'),
  Schema.Literal('NON_FAST_FORWARD'),
  Schema.Literal('GIT_REJECTED'),
  Schema.Literal('DEADLINE_EXCEEDED'),
  Schema.Literal('OUTCOME_UNKNOWN'),
  Schema.Literal('PROCESS_GROUP_UNCONFIRMED'),
  Schema.Literal('TOO_MANY_CHANGES'),
]);

export type GitActionReason = typeof gitActionReasonSchema.Type;

const gitActionResultSchema = Schema.Struct({
  headOid: Schema.mutableKey(
    Schema.optional(Schema.Union([Schema.String, Schema.Undefined])),
  ),
  trackingOid: Schema.mutableKey(
    Schema.optional(Schema.Union([Schema.String, Schema.Undefined])),
  ),
  sourceOid: Schema.mutableKey(
    Schema.optional(Schema.Union([Schema.String, Schema.Undefined])),
  ),
  destinationRef: Schema.mutableKey(
    Schema.optional(Schema.Union([Schema.String, Schema.Undefined])),
  ),
  stashOid: Schema.mutableKey(
    Schema.optional(Schema.Union([Schema.String, Schema.Undefined])),
  ),
  stashRetained: Schema.mutableKey(
    Schema.optional(Schema.Union([Schema.Boolean, Schema.Undefined])),
  ),
  restoreStashOid: Schema.mutableKey(
    Schema.optional(Schema.Union([Schema.String, Schema.Undefined])),
  ),
  restoreIndex: Schema.mutableKey(
    Schema.optional(Schema.Union([Schema.Boolean, Schema.Undefined])),
  ),
  branch: Schema.mutableKey(
    Schema.optional(Schema.Union([Schema.String, Schema.Undefined])),
  ),
});

export type GitActionResult = typeof gitActionResultSchema.Type;

export type GitActionOutcome = {
  state:
    | 'succeeded'
    | 'no-change'
    | 'rejected'
    | 'conflicted'
    | 'indeterminate'
    | 'interrupted';
  reason?: GitActionReason | undefined;
  message?: string | undefined;
  result?: GitActionResult | undefined;
  refreshRequired: boolean;
};

export type GitActionProblem =
  | { kind: 'hunk-range' }
  | { kind: 'duplicate-expected-file' }
  | { kind: 'merge-expectation' }
  | { kind: 'empty-commit-selection' }
  | { kind: 'missing-expected-files' }
  | { kind: 'expected-files-mismatch' }
  | { kind: 'discard-expectation' }
  | { kind: 'missing-upstream-expectation' };
