import { createFileRoute, useMatch } from '@tanstack/react-router';
import { SettingsDialog, settingsTarget } from '@/app/settings-page';

export const Route = createFileRoute('/_paired/settings/$section')({
  codeSplitGroupings: [],
  component: SettingsRoute,
});

function SettingsRoute() {
  const { section } = Route.useParams();
  const detail = useMatch({
    from: '/_paired/settings/$section/$environmentId',
    shouldThrow: false,
  });
  const target = settingsTarget(section, detail?.params.environmentId);
  return target ? <SettingsDialog {...target} /> : null;
}
