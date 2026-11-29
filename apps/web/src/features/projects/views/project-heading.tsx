import type { EnvironmentIcon } from '@porcelain/client/access/rules';
import { EnvironmentGlyph } from '@/features/access/index';
import { Badge } from '@/components/ui/badge';
import { TruncatedText } from '@/shared/views/truncated-text';

export function ProjectReconnectingBadge({
  environmentName,
}: {
  environmentName: string;
}) {
  return (
    <Badge
      variant="secondary"
      role="status"
      title={`${environmentName} is reconnecting`}
    >
      Reconnecting
    </Badge>
  );
}

export function ProjectHeading({
  projectName,
  environmentName,
  environmentIcon,
  showEnvironment,
  reconnecting,
}: {
  projectName: string;
  environmentName?: string | undefined;
  environmentIcon: EnvironmentIcon;
  showEnvironment: boolean;
  reconnecting?: boolean | undefined;
}) {
  return (
    <div
      className="flex min-w-0 flex-1 flex-col gap-0.5 px-2 py-2"
      aria-label={
        environmentName ? `${projectName} · ${environmentName}` : projectName
      }
    >
      <div className="flex min-w-0 text-xs font-semibold">
        <TruncatedText text={projectName} />
      </div>
      {showEnvironment && environmentName && (
        <div className="flex min-w-0 items-center gap-1 text-2xs text-muted-foreground">
          <div
            role="img"
            aria-label={`Computer: ${environmentName}`}
            className="flex min-w-0 items-center gap-1"
          >
            <EnvironmentGlyph
              icon={environmentIcon}
              className="size-3 shrink-0"
            />
            <TruncatedText text={environmentName} />
          </div>
          {reconnecting && (
            <ProjectReconnectingBadge environmentName={environmentName} />
          )}
        </div>
      )}
    </div>
  );
}
