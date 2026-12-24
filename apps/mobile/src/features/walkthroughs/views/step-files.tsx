import type { WalkthroughStop } from '@porcelain/client/walkthroughs/rules';
import { Box } from '../../../components/ui/box';
import { CardRows } from '../../../components/ui/card';
import { Item } from '../../../components/ui/item';
import { RichText } from '../../../components/ui/rich-text';
import { documentHeading } from '../../../shared/rules/document-heading';
import type { GuideReview } from '../queries/review';
import type { useChangedFileOpening } from './changed-file-opening';
import { FileReviewed, type Marking } from './file-reviewed';

export type FileOpening = ReturnType<typeof useChangedFileOpening>;

export function FileRows({
  paths,
  opening,
  review,
  marking,
}: {
  paths: readonly string[];
  opening: FileOpening;
  review: GuideReview;
  marking: Marking;
}) {
  return (
    <CardRows>
      {paths.map((path) => {
        const { title, subtitle } = documentHeading(path);
        return (
          <Item
            key={path}
            size="compact"
            title={title}
            titleNumberOfLines={1}
            {...(subtitle ? { description: subtitle } : {})}
            descriptionNumberOfLines={1}
            accessibilityLabel={`Open ${path}`}
            action={
              <FileReviewed path={path} review={review} marking={marking} />
            }
            {...opening.row(path)}
          />
        );
      })}
    </CardRows>
  );
}

export function StepFiles({
  groups,
  ...rows
}: Omit<Parameters<typeof FileRows>[0], 'paths'> & {
  groups: WalkthroughStop['files'];
}) {
  return groups.map(({ note, paths }, index) => (
    <Box key={index} gap={2}>
      {note ? <RichText text={note} variant="secondary" tone="muted" /> : null}
      <FileRows {...rows} paths={paths} />
    </Box>
  ));
}
