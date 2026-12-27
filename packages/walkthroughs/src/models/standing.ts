import { Schema } from 'effect';

export const walkthroughStandingSchema = Schema.Struct({
  runId: Schema.String,
  state: Schema.Literals(['writing', 'ready', 'failed']),
  opened: Schema.Boolean,
  openCalls: Schema.Int,
});
export type WalkthroughStanding = typeof walkthroughStandingSchema.Type;
