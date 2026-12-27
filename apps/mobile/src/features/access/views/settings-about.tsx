import { osName } from 'expo-device';
import { HELP_LINKS } from '@porcelain/client/preferences/rules';
import { mobileVersion } from '../../../shared/adapters/app-version';
import { usePreviewLink } from '../../../shared/adapters/preview-link';
import { Box } from '../../../components/ui/box';
import { Button } from '../../../components/ui/button';
import { ErrorState } from '../../../components/ui/error-state';
import { SettingsAppUpdate } from './app-update';
import { Text } from '../../../components/ui/text';

export function SettingsAbout() {
  const link = usePreviewLink();
  return (
    <Box padding={4} gap={2}>
      <Text variant="caption" tone="muted" className="text-center">
        Porcelain for {osName ?? 'mobile'} {mobileVersion}
      </Text>
      <SettingsAppUpdate />
      <Box className="flex-row flex-wrap items-center justify-center">
        <Button
          testID="settings-guide"
          label="Guide"
          variant="plain"
          size="sm"
          onPress={() => link.open(HELP_LINKS.guide)}
        />
        <Button
          testID="settings-report-problem"
          label="Report a problem"
          variant="plain"
          size="sm"
          onPress={() => link.open(HELP_LINKS.report)}
        />
        <Button
          testID="settings-privacy-policy"
          label="Privacy policy"
          variant="plain"
          size="sm"
          onPress={() =>
            link.open('https://porcelain.fabiofiorita.com/privacy/')
          }
        />
      </Box>
      {link.error ? <ErrorState message={link.error} /> : null}
    </Box>
  );
}
