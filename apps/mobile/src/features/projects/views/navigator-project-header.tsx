import type { ReactNode } from 'react';
import { navigatorUncommittedLabel } from '@porcelain/client/projects/rules';
import { DisclosureHeader } from '../../../components/ui/disclosure-header';
import { StatusDot } from '../../../components/ui/status-dot';
import { Text } from '../../../components/ui/text';

export function NavigatorProjectHeader({
  name,
  identity,
  expanded,
  summary,
  actions,
  onToggle,
}: {
  name: string;
  identity: string;
  expanded: boolean;
  summary: { changes: number; failing: boolean } | undefined;
  actions: ReactNode;
  onToggle: () => void;
}) {
  const shown = !expanded && summary ? summary : undefined;
  const description = shown
    ? [
        shown.changes > 0
          ? `${shown.changes} uncommitted ${shown.changes === 1 ? 'file' : 'files'}`
          : undefined,
        shown.failing ? 'Checks failed' : undefined,
      ]
        .filter(Boolean)
        .join(', ')
    : '';
  return (
    <DisclosureHeader
      title={name}
      expanded={expanded}
      accessibilityLabel={`${expanded ? 'Collapse' : 'Expand'} ${identity}${description ? `, ${description}` : ''}`}
      action={actions}
      onToggle={onToggle}
      detail={
        <>
          {shown && shown.changes > 0 ? (
            <Text
              accessible={false}
              variant="caption"
              tone="muted"
              numberOfLines={1}
              className="shrink-0 tabular-nums"
            >
              {navigatorUncommittedLabel(shown.changes)}
            </Text>
          ) : null}
          {shown?.failing ? (
            <StatusDot label="Checks failed" tone="del" />
          ) : null}
        </>
      }
    />
  );
}
