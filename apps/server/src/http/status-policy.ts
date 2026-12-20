import { STATUS_CODES } from 'node:http';
import { HttpApiError } from 'effect/http-api';
import { HttpServerError } from 'effect/http';
import { RequestError } from '../runtime/errors/request-error.ts';
import {
  DeviceNotFoundError,
  InvalidDeviceDetailsError,
  InvalidPairingAddressError,
  InvalidPairingError,
  DeviceViewerRequiredError,
  InvalidTailnetHostnameError,
  InvalidTunnelHostnameError,
  MissingTailnetHostnameError,
  MissingEnvironmentIdentityError,
  MissingTunnelHostnameError,
  NoLocalNetworkError,
  ReviewGitSettingsNotConfiguredError,
  ReviewGitSettingsTrustRequiredError,
  ServiceNotManagedError,
  UnidentifiedLocalNetworkError,
  ServiceUpdateNotOfferedError,
  ServiceUpdateRunningError,
  TooManyPairingAttemptsError,
  TooManyLiveTicketsError,
  UntrustedDeviceError,
  RemoteRouteInUseError,
  WaysInChangedError,
  WaysInPermissionRequiredError,
  SharingManagementRequiredError,
} from '@porcelain/access/errors';
import {
  BranchBaseNotFoundError,
  CommitNotFoundError,
  IncompleteDiffReadError,
  SelectionMismatchError,
  UnbornBranchError,
  UnnamedDiffSelectionError,
  UnrelatedBranchError,
} from '@porcelain/changes/errors';
import { type RunGitActionResponse } from '@porcelain/contracts/git-actions';
import {
  API_ERROR_STATUS,
  type ApiError,
  type ApiErrorCode,
} from '@porcelain/contracts/shared';
import {
  ContentChangedError,
  CrossDeviceMoveError,
  DirectoryTooLargeError,
  DiskFullError,
  EntryExistsError,
  FileTooLargeError,
  InvalidMoveError,
  PathNotFoundError,
  PathNotReadableError,
  TrashUnavailableError,
  UnsupportedAssetTypeError,
  UnsupportedEntryNameError,
  UnsupportedTextError,
} from '@porcelain/files/errors';
import {
  CommitDraftSelectionError,
  CommitDraftTooLargeError,
  CommitGenerationFailedError,
  CommitGroupsMismatchError,
  CommitToolFailedError,
  CommitToolMissingError,
  DiscardExpectationMismatchError,
  DuplicateExpectedFileError,
  EmptyCommitSelectionError,
  ExpectedFilesMismatchError,
  GitActionNotFoundError,
  GitActionReceiptMismatchError,
  InvalidHunkRangeError,
  MergeExpectationMismatchError,
  MissingExpectedFilesError,
  MissingUpstreamExpectationError,
  UnsupportedCommitModelError,
  WorktreeCleanupRefusedError,
} from '@porcelain/git-actions/errors';
import {
  GitActionRejectedError,
  isRepositoryUnavailable,
  HistorySnapshotUnavailableError,
  HistoryWorktreeUnavailableError,
  InvalidHistoryRequestError,
  ReadLimitExceededError,
  UnsupportedHistoryDataError,
  GitTimeoutError,
  InspectionLimitError,
  InvalidGitDiffError,
  InvalidGitStatusError,
  UnsupportedGitFiltersError,
  UnsupportedPathEncodingError,
} from '@porcelain/git/errors';
import {
  InvalidLineRangeError,
  WorktreeChangedError,
  WorktreeNotFoundError,
  RepositoryUnavailableError,
} from '@porcelain/kernel/errors';
import {
  BranchArchiveRefusedError,
  PullRequestWorktreeRefusedError,
  FilePreferenceLimitError,
  FolderNotFoundError,
  FolderNotReadableError,
  OpenTargetNotFoundError,
  ProjectNotFoundError,
  ProjectReconnectionRefusedError,
  RepositoryInspectionFailedError,
  UnsupportedFolderNameError,
  WorktreeUnavailableError,
} from '@porcelain/projects/errors';
import {
  DraftCommentNotFoundError,
  DraftCommentPublishedError,
  GitHubPullRequestNotFoundError,
  GitHubReadError,
  PullRequestActionRefusedError,
  PullRequestMergeRefusedError,
  PullRequestReviewFailedError,
  ReviewChangedError,
  ReviewedMarkConflictError,
} from '@porcelain/reviews/errors';
import { ApplicationClosedError } from '../runtime/errors/application-closed-error.ts';

type ErrorClass = abstract new (...args: never[]) => Error;

type StatusRule = {
  errors: readonly ErrorClass[];
  message?: string;
  withoutBody?: true;
} & (
  | { code: ApiErrorCode; statusCode?: never }
  | { statusCode: number; code?: never }
);

type StatusResponse = {
  statusCode: number;
  body: ApiError | undefined;
};

const INVALID_REQUEST = 'Invalid request';
const REPOSITORY_UNAVAILABLE = 'Repository could not be inspected';
const OPERATION_UNAVAILABLE = 'Operation unavailable';

const rules: readonly StatusRule[] = [
  {
    errors: [GitHubReadError],
    statusCode: 503,
    message: 'GitHub is unavailable',
  },
  {
    errors: [WorktreeCleanupRefusedError],
    statusCode: 409,
  },
  {
    errors: [GitHubPullRequestNotFoundError],
    statusCode: 404,
    message: 'GitHub has no such pull request',
  },
  {
    errors: [
      InvalidPairingAddressError,
      InvalidDeviceDetailsError,
      InvalidTunnelHostnameError,
      MissingTunnelHostnameError,
      InvalidTailnetHostnameError,
      MissingTailnetHostnameError,
      InvalidHistoryRequestError,
    ],
    statusCode: 400,
  },
  {
    errors: [
      SelectionMismatchError,
      InvalidLineRangeError,
      UnnamedDiffSelectionError,
      InvalidHunkRangeError,

      InvalidMoveError,
      DuplicateExpectedFileError,
      MergeExpectationMismatchError,
      EmptyCommitSelectionError,
      ExpectedFilesMismatchError,
      DiscardExpectationMismatchError,
      MissingExpectedFilesError,
      MissingUpstreamExpectationError,

      GitHubReadError,
    ],
    statusCode: 400,
    message: INVALID_REQUEST,
  },
  { errors: [InvalidPairingError], statusCode: 401 },
  {
    errors: [
      DeviceViewerRequiredError,
      UntrustedDeviceError,
      WaysInPermissionRequiredError,
      SharingManagementRequiredError,
      ReviewGitSettingsTrustRequiredError,
    ],
    statusCode: 403,
  },
  {
    errors: [
      WorktreeNotFoundError,

      ProjectNotFoundError,
      OpenTargetNotFoundError,
      CommitNotFoundError,
      BranchBaseNotFoundError,
      PathNotFoundError,
      FolderNotFoundError,
      GitActionNotFoundError,
      DeviceNotFoundError,
      DraftCommentNotFoundError,
    ],
    statusCode: 404,
  },
  {
    errors: [WorktreeChangedError],
    message: 'Refresh status and retry inspection',
    code: 'worktree_changed',
  },
  { errors: [ContentChangedError], code: 'content_changed' },
  {
    errors: [
      EntryExistsError,

      ReviewedMarkConflictError,
      DraftCommentPublishedError,
      ReviewChangedError,
      PullRequestMergeRefusedError,
      PullRequestActionRefusedError,
      BranchArchiveRefusedError,
      PullRequestWorktreeRefusedError,
      ProjectReconnectionRefusedError,
      UnrelatedBranchError,
      UnbornBranchError,
      ServiceNotManagedError,
      ServiceUpdateNotOfferedError,
      ServiceUpdateRunningError,
      NoLocalNetworkError,
      UnidentifiedLocalNetworkError,
      WaysInChangedError,
      RemoteRouteInUseError,
      ReviewGitSettingsNotConfiguredError,
    ],
    statusCode: 409,
  },
  {
    errors: [GitActionReceiptMismatchError],
    statusCode: 409,
    message: 'Git action request does not match its receipt',
  },
  {
    errors: [FilePreferenceLimitError],
    statusCode: 409,
    message: 'File preference limit reached',
  },
  {
    errors: [TooManyPairingAttemptsError, TooManyLiveTicketsError],
    statusCode: 429,
  },
  {
    errors: [InspectionLimitError],
    statusCode: 413,
    message: 'Git inspection exceeds its limit',
  },
  {
    errors: [WorktreeUnavailableError, RepositoryUnavailableError],
    statusCode: 422,
    message: REPOSITORY_UNAVAILABLE,
  },
  {
    errors: [
      IncompleteDiffReadError,
      PathNotReadableError,
      FolderNotReadableError,
      RepositoryInspectionFailedError,
      UnsupportedEntryNameError,
      UnsupportedFolderNameError,
      DirectoryTooLargeError,
      CrossDeviceMoveError,
      TrashUnavailableError,
      UnsupportedAssetTypeError,

      CommitDraftSelectionError,
      CommitDraftTooLargeError,
      CommitGenerationFailedError,
      CommitGroupsMismatchError,
      CommitToolFailedError,
      CommitToolMissingError,
      UnsupportedCommitModelError,
    ],
    statusCode: 422,
  },
  { errors: [UnsupportedTextError], code: 'unsupported_text' },
  { errors: [FileTooLargeError], code: 'file_too_large' },
  {
    errors: [DiskFullError],
    statusCode: 422,
    message: 'There is not enough space on the disk',
  },
  {
    errors: [GitActionRejectedError],
    statusCode: 422,
    message: 'Git refused the operation; refresh and try again',
  },
  {
    errors: [UnsupportedGitFiltersError],
    statusCode: 422,
    message: 'Git conversion filters are unsupported for worktree inspection',
  },
  {
    errors: [UnsupportedPathEncodingError],
    statusCode: 422,
    message: 'Git paths require valid UTF-8',
  },
  {
    errors: [HistoryWorktreeUnavailableError],
    statusCode: 422,
    message: 'Worktree is unavailable',
  },
  {
    errors: [HistorySnapshotUnavailableError],
    statusCode: 422,
    message: 'History snapshot is unavailable; start a new listing',
  },
  {
    errors: [ReadLimitExceededError],
    statusCode: 422,
    message: 'History read exceeds its limit',
  },
  {
    errors: [UnsupportedHistoryDataError],
    statusCode: 422,
    message: 'History contains unsupported data',
  },
  {
    errors: [PullRequestReviewFailedError],
    statusCode: 502,
  },
  {
    errors: [InvalidGitDiffError, InvalidGitStatusError],
    statusCode: 502,
    message: 'Git produced output that could not be read',
  },
  {
    errors: [
      ApplicationClosedError,
      GitTimeoutError,
      MissingEnvironmentIdentityError,
    ],
    statusCode: 503,
    message: OPERATION_UNAVAILABLE,
  },
];

function response(
  statusCode: number,
  message: string,
  code?: ApiErrorCode,
): StatusResponse {
  return {
    statusCode,
    body: {
      statusCode,
      error: STATUS_CODES[statusCode] ?? 'Error',
      message,
      ...(code ? { code } : {}),
    },
  };
}

export function gitActionReceiptStatus(
  receipt: Pick<RunGitActionResponse, 'state'>,
): number {
  if (receipt.state === 'running') return 202;
  if (receipt.state === 'interrupted') return 503;
  if (receipt.state === 'rejected' || receipt.state === 'conflicted')
    return 409;
  return 200;
}

export function toStatusResponse(error: unknown): StatusResponse {
  if (error instanceof RequestError)
    return response(error.statusCode, error.message);
  if (HttpApiError.HttpApiSchemaError.is(error))
    return response(
      error.kind === 'Body' || error.kind === 'ResponseHeaders' ? 500 : 400,
      error.kind === 'Body' || error.kind === 'ResponseHeaders'
        ? 'Operation failed'
        : INVALID_REQUEST,
    );
  if (HttpServerError.isHttpServerError(error)) {
    if (error.reason._tag === 'RouteNotFound')
      return response(
        404,
        `Route ${error.reason.request.method}:${error.reason.request.url} not found`,
      );
    if (error.reason._tag === 'RequestParseError')
      return response(400, INVALID_REQUEST);
  }
  if (error instanceof Error) {
    const rule = rules.find((entry) =>
      entry.errors.some((errorClass) => error instanceof errorClass),
    );
    if (rule) {
      const statusCode =
        rule.code === undefined ? rule.statusCode : API_ERROR_STATUS[rule.code];
      if (rule.withoutBody) return { statusCode, body: undefined };
      return response(statusCode, rule.message ?? error.message, rule.code);
    }
    if ('validation' in error) return response(400, INVALID_REQUEST);
  }
  if (isRepositoryUnavailable(error))
    return response(422, REPOSITORY_UNAVAILABLE);
  if (isAbandoned(error)) return response(503, OPERATION_UNAVAILABLE);
  return response(500, 'Operation failed');
}

export function abandonedByClient(
  error: unknown,
  clientGone: boolean,
): boolean {
  return (
    clientGone && error instanceof DOMException && error.name === 'AbortError'
  );
}

function isAbandoned(error: unknown) {
  return (
    error instanceof DOMException &&
    (error.name === 'TimeoutError' || error.name === 'AbortError')
  );
}
