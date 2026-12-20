import type { EnvironmentIcon } from '@porcelain/client/access/rules';
import { EnvironmentGlyph } from '@/features/access/index';
import { Badge } from '@/components/ui/badge';
import { TruncatedText } from '@/shared/views/truncated-text';
import { cn } from '@/shared/lib/utils';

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

export function ComputerLabel({
  name,
  icon,
  className,
}: {
  name: string;
  icon: EnvironmentIcon;
  className?: string | undefined;
}) {
  return (
    <div
      role="img"
      aria-label={`Computer: ${name}`}
      className={cn(
        'flex min-w-0 items-center gap-1 text-2xs font-normal text-muted-foreground',
        className,
      )}
    >
      <EnvironmentGlyph icon={icon} className="size-3 shrink-0" />
      <TruncatedText text={name} />
    </div>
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
      className="flex min-w-0 flex-1 items-center gap-2 py-1.5 pl-2"
      aria-label={
        environmentName ? `${projectName} · ${environmentName}` : projectName
      }
    >
      <TruncatedText
        className={cn(
          'min-w-0 text-ui font-semibold text-foreground',
          showEnvironment && environmentName && 'max-w-3/4 shrink-0',
        )}
        text={projectName}
      />
      {showEnvironment && environmentName && (
        <ComputerLabel
          name={environmentName}
          icon={environmentIcon}
          className="flex-1"
        />
      )}
      {reconnecting && environmentName && (
        <ProjectReconnectingBadge environmentName={environmentName} />
      )}
    </div>
  );
}
