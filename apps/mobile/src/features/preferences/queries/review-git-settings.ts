import { useAtomValue } from '@effect/atom-react';
import {
  readReviewGitSettingsView,
  reviewGitSettingsTrust,
} from '@porcelain/client/preferences';
import { supportingFilesApart } from '@porcelain/client/preferences/rules';
import type { RuntimeConnection } from '@porcelain/client/transport';

export function useReviewGitSettings(connection: RuntimeConnection) {
  return useAtomValue(readReviewGitSettingsView(connection));
}

export function useSupportingFilesApart(connection: RuntimeConnection) {
  return supportingFilesApart(useReviewGitSettings(connection));
}

export function useReviewGitSettingsTrust(connection: RuntimeConnection) {
  return useAtomValue(reviewGitSettingsTrust(connection));
}
