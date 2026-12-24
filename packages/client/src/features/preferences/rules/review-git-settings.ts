import type {
  ReadReviewGitSettingsResponse,
  ReviewGitSettings,
} from '@porcelain/contracts/access';

export type ReviewGitSettingsView =
  | { kind: 'reading' }
  | { kind: 'unreadable'; message: string }
  | {
      kind: 'ready';
      settings: ReviewGitSettings;
      preview?: ReviewGitSettings;
      revision: number;
      unreadable: string | undefined;
    };

const UNREADABLE = 'Changes & Git settings could not be read.';

function failureMessage(error: unknown): string {
  return error instanceof Error &&
    (error.name === 'ConnectionError' || error.name === 'RequestError')
    ? `${UNREADABLE} ${error.message}`
    : UNREADABLE;
}

export function reviewGitSettingsView(read: {
  confirmed:
    | (ReadReviewGitSettingsResponse & { preview?: ReviewGitSettings })
    | undefined;
  failure: { error: unknown } | undefined;
}): ReviewGitSettingsView {
  const { confirmed, failure } = read;
  if (confirmed === undefined) {
    if (failure === undefined) return { kind: 'reading' };
    return { kind: 'unreadable', message: failureMessage(failure.error) };
  }
  return {
    kind: 'ready',
    settings: confirmed.settings,
    ...(confirmed.preview && { preview: confirmed.preview }),
    revision: confirmed.revision,
    unreadable:
      failure === undefined ? undefined : failureMessage(failure.error),
  };
}

export function confirmedReviewGitSettings(
  view: ReviewGitSettingsView,
): ReviewGitSettings | undefined {
  return view.kind === 'ready' && view.unreadable === undefined
    ? view.settings
    : undefined;
}

export function shownReviewGitSettings(
  view: ReviewGitSettingsView,
): ReviewGitSettings | undefined {
  return view.kind === 'ready' ? (view.preview ?? view.settings) : undefined;
}

export function supportingFilesApart(view: ReviewGitSettingsView): boolean {
  return view.kind !== 'ready' || view.settings.collapseSpecs;
}

export function reviewGitSettingsBlock(
  view: ReviewGitSettingsView,
): string | undefined {
  switch (view.kind) {
    case 'reading':
      return 'Reading Changes & Git settings for this computer…';
    case 'unreadable':
      return view.message;
    case 'ready':
      return view.unreadable;
  }
}

export function reviewGitSettingsSaveMessage(error: unknown): string {
  return error instanceof Error && error.message.length > 0
    ? error.message
    : 'Changes & Git settings could not be saved. Try again.';
}
