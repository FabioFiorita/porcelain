import { reviewProgress } from '@porcelain/client/walkthroughs/rules';
import { IconButton } from '../../../components/ui/icon-button';
import type { GuideReview } from '../queries/review';
import type { useMarkFiles } from '../commands/review';

export type Marking = ReturnType<typeof useMarkFiles>;

export function FileReviewed({
  path,
  review,
  marking,
}: {
  path: string;
  review: GuideReview;
  marking: Marking;
}) {
  const items = review.of(path);
  const { total, left } = reviewProgress(items);
  if (total === 0) return null;
  const reviewed = left === 0;
  return (
    <IconButton
      icon={reviewed ? 'reviewed' : 'unreviewed'}
      size="sm"
      accessibilityLabel={
        reviewed ? `Unmark ${path} reviewed` : `Mark ${path} reviewed`
      }
      tone={reviewed ? 'add' : 'muted'}
      disabled={marking.disabled}
      onPress={() => marking.toggle(items)}
    />
  );
}
