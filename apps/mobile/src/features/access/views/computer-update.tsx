import { useState } from 'react';
import { useAtom, useAtomSet, useAtomValue } from '@effect/atom-react';
import {
  checkServiceUpdate,
  runSettingsUpdates,
  settingsUpdateBatch,
  settingsUpdateTrust,
  settingsUpdateVersion,
  settingsUpdateAvailable,
  type ServiceUpdateTarget,
  type SettingsUpdateEntry,
} from '@porcelain/client/access';
import { serviceUpdateCheckProblem } from '@porcelain/client/access/rules';
import { Box } from '../../../components/ui/box';
import { Item } from '../../../components/ui/item';
import { Separator } from '../../../components/ui/separator';
import { Icon } from '../../../components/ui/icon';
import { Button } from '../../../components/ui/button';
import { Spinner } from '../../../components/ui/spinner';
import { Text } from '../../../components/ui/text';
import { useServiceUpdates } from '../queries/service-updates';

export function ComputerUpdate({ environmentId }: { environmentId: string }) {
  const { rows } = useServiceUpdates();
  const row = rows.find(
    (entry) => entry.remote.environmentId === environmentId,
  );
  return row ? <ConnectedComputerUpdate row={row} /> : null;
}

function ConnectedComputerUpdate({
  row,
}: {
  row: ReturnType<typeof useServiceUpdates>['rows'][number];
}) {
  const batch = useAtomValue(settingsUpdateBatch);
  const target = row.target;
  const entry = batch.entries.find(
    (candidate) => candidate.id === row.remote.environmentId,
  );
  const inBatch =
    batch.running &&
    entry &&
    (entry.status === 'queued' || entry.status === 'updating');
  return (
    <>
      <Box paddingX={4} paddingY={2} gap={2}>
        {target ? (
          <Text variant="caption" tone="muted">
            {target.state.version ?? 'Unknown version'}
            {settingsUpdateAvailable(target) && target.state.latest
              ? ` → ${target.state.latest}`
              : ''}
          </Text>
        ) : null}
        {inBatch ? (
          <Text variant="caption" tone="muted">
            {entry.status === 'queued' ? 'Queued' : 'Updating'}
          </Text>
        ) : null}
        {!inBatch && target ? <ServiceUpdateNote target={target} /> : null}
        {entry && !inBatch ? <UpdateOutcome entry={entry} /> : null}
      </Box>
      {!inBatch && target && row.confirmed ? (
        <ServiceUpdateAction target={target} />
      ) : null}
    </>
  );
}

function ServiceUpdateNote({ target }: { target: ServiceUpdateTarget }) {
  if (!target.state.managed)
    return (
      <Text variant="caption" tone="muted">
        This server runs outside the installed service. Update it with npm, then
        run porcelain service update.
      </Text>
    );
  const problem = serviceUpdateCheckProblem(target.state);
  if (problem)
    return (
      <Text variant="caption" tone="muted">
        {problem}
      </Text>
    );
  if (settingsUpdateTrust(target)) return null;
  if (target.state.running) return <Spinner />;
  if (settingsUpdateVersion(target)) return null;
  return (
    <Text variant="caption" tone="muted">
      {target.state.available ? 'Update unavailable' : 'Up to date'}
    </Text>
  );
}

function ServiceUpdateAction({ target }: { target: ServiceUpdateTarget }) {
  const batch = useAtomValue(settingsUpdateBatch);
  const [, run] = useAtom(runSettingsUpdates);
  const trust = settingsUpdateTrust(target);
  const version = settingsUpdateVersion(target);
  if (!target.state.managed || target.state.running) return null;
  if (trust) return <TrustInstructions target={target} trust={trust} />;
  if (!version) return null;
  return (
    <>
      <Separator />
      <Item
        title={`Update to ${version}`}
        leading={<Icon name="refresh" tone="brand" />}
        disabled={batch.running}
        onPress={() => run([target])}
      />
    </>
  );
}

function TrustInstructions({
  target,
  trust,
}: {
  target: ServiceUpdateTarget;
  trust: NonNullable<ReturnType<typeof settingsUpdateTrust>>;
}) {
  const [expanded, setExpanded] = useState(false);
  const check = useAtomSet(checkServiceUpdate(target.connection));
  return (
    <>
      <Separator />
      <Item
        title={expanded ? 'Hide trust instructions' : trust.label}
        leading={<Icon name="lock" tone="muted" />}
        trailing={<Icon name={expanded ? 'collapse' : 'down'} tone="muted" />}
        accessibilityLabel={`${expanded ? 'Hide trust instructions' : 'Needs trust'} for ${target.name}`}
        onPress={() => setExpanded(!expanded)}
      />
      {expanded ? (
        <Box paddingX={4} paddingY={2} gap={2}>
          <Text variant="secondary">
            This device can’t update {target.name} yet.
          </Text>
          <Text variant="caption" selectable>
            {trust.hint}
          </Text>
          {trust.deviceId ? (
            <Text
              selectable
              variant="code"
              accessibilityLabel={`Device ID on ${target.name}: ${trust.deviceId}. Touch and hold to copy.`}
            >
              {trust.deviceId}
            </Text>
          ) : null}
          <Text variant="caption" tone="muted">
            {trust.deviceId ? 'Touch and hold to copy the device ID. ' : ''}
            Check again after allowing updates.
          </Text>
          <Button
            variant="plain"
            label="Check updates again"
            onPress={() => check(undefined)}
          />
        </Box>
      ) : null}
    </>
  );
}

function UpdateOutcome({ entry }: { entry: SettingsUpdateEntry }) {
  if (entry.status === 'failed')
    return (
      <Text variant="caption" tone="destructive" accessibilityRole="alert">
        {entry.message}
      </Text>
    );
  let label = 'Updating';
  if (entry.status === 'queued') label = 'Queued';
  if (entry.status === 'updated') label = `Updated to ${entry.version}`;
  return (
    <Text variant="caption" tone="muted">
      {label}
    </Text>
  );
}
