import { openSettings } from 'expo-linking';
import { Box } from '../../../components/ui/box';
import { Button } from '../../../components/ui/button';
import { CardRows } from '../../../components/ui/card';
import { ErrorState } from '../../../components/ui/error-state';
import { GroupHeader } from '../../../components/ui/group-header';
import { Text } from '../../../components/ui/text';
import {
  pushNotificationsSupported,
  pushService,
  useNotificationSetting,
} from '../../notifications';
import { PreferenceSwitch } from './preference-choice';

export function NotificationSettings({
  checked,
  disabled,
}: {
  checked: boolean;
  disabled: boolean;
}) {
  const { permission, failed, missed, turn, tryAgain } =
    useNotificationSetting();
  if (!pushNotificationsSupported)
    return (
      <Box gap={2}>
        <GroupHeader variant="section" label="Notifications" />
        <Text variant="secondary">
          This copy of the app was built without Firebase, so it can’t tell you
          when a Walkthrough is ready.
        </Text>
      </Box>
    );
  return (
    <Box gap={2}>
      <GroupHeader variant="section" label="Notifications" />
      <CardRows>
        <PreferenceSwitch
          testID="notify-walkthrough-ready"
          label="When a Walkthrough is ready"
          description={`Sent through Expo and ${pushService}, without project, branch or file names.`}
          checked={checked}
          disabled={disabled}
          onChange={turn}
        />
      </CardRows>
      {checked && permission === 'refused' ? (
        <Box gap={2}>
          <Text variant="secondary">
            Notifications from Porcelain are turned off on this device.
          </Text>
          <Button
            label="Open Settings"
            variant="tonal"
            onPress={() => void openSettings()}
          />
        </Box>
      ) : null}
      {checked && permission === 'not-asked' ? (
        <Button
          label="Allow notifications"
          variant="tonal"
          onPress={() => turn(true)}
        />
      ) : null}
      {failed ? (
        <ErrorState
          message="Could not reach the notification service."
          retry={{ label: 'Try again', onPress: tryAgain }}
        />
      ) : null}
      {permission === 'allowed' && missed.length > 0 ? (
        <Text variant="secondary" tone="muted">
          {`${missed.join(', ')} did not get this change. Porcelain sends it again when you next open the app. If it stays, update Porcelain there.`}
        </Text>
      ) : null}
    </Box>
  );
}
