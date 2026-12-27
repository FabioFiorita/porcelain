import { usePreviewLink } from '../../../shared/adapters/preview-link';
import { storeListing } from '../../../shared/adapters/store-listing';
import { Button } from '../../../components/ui/button';
import { ErrorState } from '../../../components/ui/error-state';
import { Text } from '../../../components/ui/text';
import { useAppUpdate, useLookForAppUpdate } from '../commands/app-update';

export function SettingsAppUpdate() {
  const update = useAppUpdate();
  if (!update.enabled) return null;
  if (update.ready)
    return (
      <>
        <RestartToUpdate />
        {update.restartFailed ? (
          <ErrorState message="Porcelain could not restart. Close it and open it again to update." />
        ) : null}
      </>
    );
  return (
    <>
      <Button
        testID="settings-check-for-updates"
        label="Check for updates"
        variant="plain"
        pending={update.checking}
        onPress={update.check}
      />
      {update.current ? (
        <Text variant="caption" tone="muted" className="text-center">
          Porcelain is up to date
        </Text>
      ) : null}
      {update.failed ? (
        <ErrorState message="Updates could not be checked. Try again when this device is online." />
      ) : null}
    </>
  );
}

function RestartToUpdate({ size }: { size?: 'sm' }) {
  const update = useAppUpdate();
  return (
    <Button
      testID="restart-to-update"
      label="Restart to update"
      size={size ?? 'default'}
      pending={update.restarting}
      onPress={update.restart}
    />
  );
}

export function OutdatedAppAction() {
  const update = useAppUpdate();
  const store = usePreviewLink();
  useLookForAppUpdate();
  return update.ready ? (
    <RestartToUpdate size="sm" />
  ) : (
    <Button
      label={update.checking ? 'Getting the update' : storeListing.label}
      size="sm"
      pending={update.checking}
      onPress={() => store.open(storeListing.url)}
    />
  );
}
