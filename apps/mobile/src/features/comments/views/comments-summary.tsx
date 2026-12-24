import { useRouter } from 'expo-router';
import {
  commentSpread,
  draftCountLabel,
  openComments,
  postedComments,
  unfinishedCount,
  unfinishedCountLabel,
} from '@porcelain/client/comments/rules';
import { Box } from '../../../components/ui/box';
import { Button } from '../../../components/ui/button';
import { Text } from '../../../components/ui/text';
import type { Workspace } from '../../projects/index';
import { useComments, useUnfinishedComments } from '../queries/comments';

export function CommentsSummary({ workspace }: { workspace: Workspace }) {
  const router = useRouter();
  const { view } = useComments(workspace);
  const open = openComments(view);
  const posted = postedComments(view).length;
  const unfinished = unfinishedCount(useUnfinishedComments(workspace), view);
  const publish = () =>
    router.push({
      pathname: '/publish-comments',
      params: { workspace: workspace.key },
    });
  if (open.length === 0 && posted === 0 && unfinished === 0) return null;
  const others = [
    ...(posted > 0
      ? [posted === 1 ? '1 comment posted' : `${posted} comments posted`]
      : []),
    ...(unfinished > 0 ? [unfinishedCountLabel(unfinished)] : []),
  ];
  return (
    <Box className="flex-row flex-wrap items-center justify-between" gap={2}>
      <Text variant="secondary" className="min-w-0 shrink">
        {open.length > 0 ? (
          <>
            {draftCountLabel(open.length)}
            <Text variant="secondary" tone="muted">
              {' '}
              · {commentSpread(open)}
              {unfinished > 0 ? ` · ${unfinished} unfinished` : ''}
            </Text>
          </>
        ) : (
          <Text variant="secondary" tone="muted">
            {others.join(' · ')}
          </Text>
        )}
      </Text>
      <Button
        label={open.length > 0 ? 'Publish review' : 'Show'}
        variant="plain"
        size="sm"
        className="-mr-3.5"
        onPress={publish}
      />
    </Box>
  );
}
