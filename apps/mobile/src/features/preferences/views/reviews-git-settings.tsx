import { useState } from 'react';
import { useAtomRef } from '@effect/atom-react';
import { archiveSettings } from '@porcelain/client/projects/rules';
import {
  confirmedReviewGitSettings,
  reviewGitSettingsBlock,
  shownReviewGitSettings,
} from '@porcelain/client/preferences/rules';
import type { RuntimeConnection } from '@porcelain/client/transport';
import { Box } from '../../../components/ui/box';
import { CardRows } from '../../../components/ui/card';
import { ErrorState } from '../../../components/ui/error-state';
import { GroupHeader } from '../../../components/ui/group-header';
import { Spinner } from '../../../components/ui/spinner';
import { Text } from '../../../components/ui/text';
import { remoteConnectionState } from '../../../shared/application/store';
import { useReviewGitSettings } from '../queries/review-git-settings';
import { useReviewGitSettingsCommands } from '../commands/review-git-settings';
import { PreferencesLayout } from './preferences-page';
import { PreferenceChoice, PreferenceSwitch } from './preference-choice';

function ComputerReviewGitSettings({
  connection,
}: {
  connection: RuntimeConnection;
}) {
  const view = useReviewGitSettings(connection);
  const { save, saving, failure, readAgain } =
    useReviewGitSettingsCommands(connection);
  const settings = shownReviewGitSettings(view);
  const disabled = confirmedReviewGitSettings(view) === undefined || saving;
  const block = reviewGitSettingsBlock(view);
  return (
    <>
      {view.kind === 'reading' ? <Spinner /> : null}
      {block && view.kind !== 'reading' ? (
        <ErrorState
          message={`${block}\nPull and Archive wait until they can be read again.`}
          retry={{ label: 'Read settings again', onPress: readAgain }}
        />
      ) : null}
      {failure ? <ErrorState message={failure} /> : null}
      <Box>
        <GroupHeader variant="section" label="When archiving a review" />
        <CardRows>
          {archiveSettings.map(({ key, label, description }) => (
            <PreferenceSwitch
              key={key}
              label={label}
              description={description}
              checked={settings?.[key] ?? false}
              disabled={disabled}
              onChange={(value) => save({ [key]: value })}
            />
          ))}
        </CardRows>
      </Box>
      <Box>
        <GroupHeader variant="section" label="Reviews" />
        <CardRows>
          <PreferenceSwitch
            label="Supporting files"
            description="Show code first, with tests, docs, data, assets and deleted files in their own collapsed list."
            checked={settings?.collapseSpecs ?? false}
            disabled={disabled}
            onChange={(collapseSpecs) => save({ collapseSpecs })}
          />
        </CardRows>
      </Box>
      <Box>
        <GroupHeader variant="section" label="Git" />
        <Box gap={3}>
          <PreferenceChoice
            label="Pull strategy"
            value={settings?.pullStrategy}
            options={[
              { value: 'merge', label: 'Merge', id: 'pull-merge' },
              { value: 'rebase', label: 'Rebase', id: 'pull-rebase' },
            ]}
            disabled={disabled}
            onChange={(pullStrategy) => save({ pullStrategy })}
          />
          <CardRows>
            <PreferenceSwitch
              label="Look for new commits"
              description="While a worktree is open, fetch its branch every five minutes. Never pulls, and never asks for a password."
              checked={settings !== undefined && settings.checkRemote !== false}
              disabled={disabled}
              onChange={(checkRemote) => save({ checkRemote })}
            />
          </CardRows>
        </Box>
      </Box>
      <Text variant="caption" tone="muted">
        Saved on the computer, for every device connected to it. Archive and
        pull run on the computer that holds the worktree.
      </Text>
    </>
  );
}

export function ReviewsGitSettings() {
  const computers = useAtomRef(remoteConnectionState);
  const [chosen, setChosen] = useState<string>();
  const computer =
    computers.find((entry) => entry.remote.environmentId === chosen) ??
    computers[0];
  return (
    <PreferencesLayout>
      {computers.length > 1 && computer ? (
        <PreferenceChoice
          label="Computer"
          description="Each computer keeps its own Changes & Git settings."
          value={computer.remote.environmentId}
          options={computers.map((entry) => ({
            value: entry.remote.environmentId,
            label: entry.remote.name,
            id: `computer-${entry.remote.environmentId}`,
          }))}
          disabled={false}
          onChange={setChosen}
        />
      ) : null}
      {computers.length === 1 && computer ? (
        <Text variant="secondary" tone="muted" numberOfLines={2}>
          Settings for {computer.remote.name}
        </Text>
      ) : null}
      {computer ? null : (
        <Text variant="secondary" tone="muted">
          Pair a computer to choose its Changes & Git settings.
        </Text>
      )}
      {computer ? (
        <ComputerReviewGitSettings
          key={computer.remote.environmentId}
          connection={computer.connection}
        />
      ) : null}
    </PreferencesLayout>
  );
}
