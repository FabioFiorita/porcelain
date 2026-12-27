import type { ReadBranchChangesResponse } from '@porcelain/contracts/changes';

type BranchChanges = ReadBranchChangesResponse;
export type BranchFile = BranchChanges['files'][number];
export type BranchRange = { baseOid: string; headOid: string };

export function branchRange(changes: BranchChanges): BranchRange | null {
  return changes.mergeBaseOid === null || changes.mergeBaseOid === undefined
    ? null
    : { baseOid: changes.mergeBaseOid, headOid: changes.head.oid };
}

const spokenError = (error: unknown, otherwise: string) =>
  error instanceof Error &&
  ['RequestError', 'ConnectionError', 'DiffNotOrganizedError'].includes(
    error.name,
  )
    ? error.message
    : otherwise;

export const branchErrorMessage = (error: unknown) =>
  spokenError(error, 'The branch could not be compared. Try again.');

export const organizeErrorMessage = (error: unknown) =>
  spokenError(error, 'The diff could not be organized. Try again.');
