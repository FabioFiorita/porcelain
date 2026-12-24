import { useAtomValue } from '@effect/atom-react';
import { minuteClock } from '@porcelain/client/history';
import { compactRelativeTime } from '@porcelain/client/history/rules';
import { Fragment, type ReactNode } from 'react';
import {
  navigatorBranchParts,
  navigatorRowSubtitle,
  navigatorRowSummary,
  type NavigatorEntry,
} from '@porcelain/client/projects/rules';
import { Box } from '../../../components/ui/box';
import { ItemMenu } from '../../../components/ui/item-menu';
import type { ItemMenuProps } from '../../../components/ui/item-menu-props';
import { RowLink } from '../../../components/ui/row-link';
import { Text } from '../../../components/ui/text';
import { worktreeChecksLabel, worktreeRow } from '../rules/worktree-row';

type Props = {
  entry: NavigatorEntry;
  saved: boolean;
  project?: { actions: ReactNode } | undefined;
  selected: boolean;
  highlighted: boolean;
  disabled: boolean;
  actions: ItemMenuProps['actions'];
  onOpen: () => void;
  onOpenPullRequest: (() => void) | undefined;
  onLayout?: ItemMenuProps['onLayout'];
};

const openPullRequestAction = 'open-pull-request';

export function NavigatorWorktreeRow({
  entry,
  saved,
  project,
  selected,
  highlighted,
  disabled,
  actions,
  onOpen,
  onOpenPullRequest,
  onLayout,
}: Props) {
  const row = worktreeRow(entry, saved);
  const review =
    entry.pullRequest.state === 'available' ? entry.pullRequest : undefined;
  const parts = navigatorRowSubtitle(entry, {
    compact: project !== undefined,
  });
  const subtitle = parts.filter((part) => part.kind !== 'pull-request');
  const badge = parts.find((part) => part.kind === 'pull-request');
  const now = useAtomValue(minuteClock);
  const summary = navigatorRowSummary(entry, {
    compact: project !== undefined,
    age:
      entry.headCommittedAt && compactRelativeTime(entry.headCommittedAt, now),
  });
  const { prefix, slug } = navigatorBranchParts(entry.name);
  const pullRequestLabel =
    review &&
    [
      `Open pull request #${review.number}`,
      entry.projectName,
      entry.environmentName,
      worktreeChecksLabel(review.checks),
    ]
      .filter(Boolean)
      .join(', ');
  const openPullRequest = disabled ? undefined : onOpenPullRequest;
  const unavailable = !entry.available;
  return (
    <ItemMenu
      actions={actions}
      title={project ? entry.projectName : row.title}
      titleContent={
        <Box className="w-full min-w-0 flex-row items-center gap-2">
          {project ? (
            <Text
              variant="body"
              weight="semibold"
              tone={unavailable ? 'muted' : 'default'}
              numberOfLines={1}
              className="min-w-0 shrink grow"
            >
              {entry.projectName}
            </Text>
          ) : (
            <Text
              variant="body"
              tone={unavailable ? 'muted' : 'default'}
              numberOfLines={1}
              ellipsizeMode="middle"
              className="w-0 min-w-0 flex-1"
            >
              {prefix ? <Text tone="muted">{prefix}</Text> : null}
              {slug}
            </Text>
          )}
          {summary ? (
            <Text
              variant="caption"
              tone="muted"
              numberOfLines={1}
              className={
                project
                  ? 'min-w-0 shrink-[100] tabular-nums'
                  : 'shrink-0 tabular-nums'
              }
            >
              {summary}
            </Text>
          ) : null}
        </Box>
      }
      size="compact"
      trailing={
        badge ? (
          <RowLink
            accessibilityLabel={pullRequestLabel ?? badge.text}
            disabled={!openPullRequest}
            onPress={() => openPullRequest?.()}
          >
            <Text
              accessible={false}
              variant="caption"
              weight={badge.failed ? 'medium' : 'normal'}
              tone={badge.failed ? 'del' : 'muted'}
              numberOfLines={1}
              className="tabular-nums"
            >
              {badge.text}
            </Text>
          </RowLink>
        ) : undefined
      }
      action={project?.actions}
      selected={selected}
      highlighted={highlighted}
      selectionTone="neutral"
      disabled={disabled}
      accessibilityLabel={[
        row.accessibilityLabel,
        unavailable ? 'Unavailable' : undefined,
        review ? worktreeChecksLabel(review.checks) : undefined,
        selected ? 'current' : undefined,
      ]
        .filter(Boolean)
        .join(', ')}
      {...(review && openPullRequest
        ? {
            accessibilityActions: [
              { name: openPullRequestAction, label: pullRequestLabel },
            ],
            onAccessibilityAction: (event) => {
              if (event.nativeEvent.actionName === openPullRequestAction)
                openPullRequest();
            },
          }
        : {})}
      onLayout={onLayout}
      {...(unavailable ? {} : { onPress: onOpen })}
    >
      {subtitle.length > 0 ? (
        <Box className="w-full min-w-0 flex-row items-center gap-1">
          {subtitle.map((part, index) => (
            <Fragment key={part.kind}>
              {index > 0 ? (
                <Text
                  accessible={false}
                  variant="caption"
                  tone="muted"
                  className="shrink-0"
                >
                  ·
                </Text>
              ) : null}
              <Text
                variant="caption"
                tone="muted"
                numberOfLines={1}
                className={
                  part.kind === 'title'
                    ? 'min-w-0 shrink'
                    : 'shrink-0 tabular-nums'
                }
              >
                {part.text}
              </Text>
            </Fragment>
          ))}
        </Box>
      ) : null}
    </ItemMenu>
  );
}
