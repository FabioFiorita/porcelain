import type { ErrorBoundaryProps } from 'expo-router';
import { osName, osVersion } from 'expo-device';
import { View } from 'react-native';
import { Button } from '../components/ui/button';
import { Screen } from '../components/ui/screen';
import { Text } from '../components/ui/text';
import { mobileVersion } from '../shared/adapters/app-version';
import { useCopyText } from '../shared/application/copy';

export function ScreenError({ error, retry }: ErrorBoundaryProps) {
  const { copy, failure } = useCopyText(
    'error details',
    'The details could not be copied.',
  );
  const details = [
    `Porcelain ${mobileVersion}, ${osName} ${osVersion}`,
    error.stack ?? String(error),
  ].join('\n');
  return (
    <Screen layout="scroll" testID="screen-error">
      <View className="flex-1 items-center justify-center gap-3 px-6 py-8">
        <Text accessibilityRole="alert" weight="semibold">
          This screen could not be shown
        </Text>
        <Text variant="secondary" tone="muted" className="text-center">
          {String(error)}
        </Text>
        <Button label="Try again" onPress={() => void retry()} />
        <Button
          label="Copy details"
          variant="tonal"
          onPress={() => copy(details)}
        />
        {failure ? (
          <Text variant="secondary" tone="destructive">
            {failure}
          </Text>
        ) : null}
      </View>
    </Screen>
  );
}
