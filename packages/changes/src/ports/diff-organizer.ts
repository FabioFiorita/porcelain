import { type Effect, Context } from 'effect';
import { type DiffNotOrganizedError } from '../errors/diff-not-organized-error.ts';
import {
  type DiffOrganizerRequest,
  type OrganizeBranchOptions as OrganizeBranchOptionsShape,
  type ProposedDiffGroup,
} from '../models/diff-organization.ts';

export interface DiffOrganizer {
  organize(
    input: DiffOrganizerRequest,
  ): Effect.Effect<readonly ProposedDiffGroup[], DiffNotOrganizedError>;
}

export const DiffOrganizer = Context.Service<
  '@porcelain/changes/DiffOrganizer',
  DiffOrganizer
>('@porcelain/changes/DiffOrganizer');

export const OrganizeBranchOptions = Context.Service<
  '@porcelain/changes/OrganizeBranchOptions',
  OrganizeBranchOptionsShape
>('@porcelain/changes/OrganizeBranchOptions');
