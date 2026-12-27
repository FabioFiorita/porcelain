import { Schema } from 'effect';
import type { CommitPlanLimits } from './agent-limits.ts';

export type DiffSortingRequest = {
  model: string;
  files: number;
  evidence: string;
};

export type DiffSortingGroup = {
  title: string;
  why: string;
  look: boolean;
  files: number[];
};

export function diffSortingSchema(limits: CommitPlanLimits) {
  const text = Schema.String.check(
    Schema.isMinLength(1),
    Schema.isMaxLength(limits.maxMessageLength),
  );
  return Schema.Struct({
    groups: Schema.Array(
      Schema.Struct({
        title: text,
        why: text,
        look: Schema.Boolean,
        files: Schema.Array(Schema.Int).check(
          Schema.isMinLength(1),
          Schema.isMaxLength(limits.maxPaths),
        ),
      }),
    ).check(Schema.isMinLength(1), Schema.isMaxLength(limits.maxGroups)),
  });
}
