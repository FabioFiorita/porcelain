import { diffLines } from '@porcelain/client/changes/rules';
import {
  excerptLines,
  plainText,
  type LineTurn,
  type WalkthroughExcerpt,
} from '@porcelain/client/walkthroughs/rules';
import { Box } from '../../../components/ui/box';
import { Card } from '../../../components/ui/card';
import { Item } from '../../../components/ui/item';
import { RichText } from '../../../components/ui/rich-text';
import { Text } from '../../../components/ui/text';
import { documentHeading } from '../../../shared/rules/document-heading';
import { sourceLanguage } from '../../../shared/rules/highlight-code';
import { DiffView } from '../../documents/index';
import { usePreferences } from '../../preferences/index';
import { useLineComments } from '../../workspace/index';
import type { ConversationOwner } from '../queries/conversations';
import type { GuideReview } from '../queries/review';
import {
  excerptSegments,
  type ExcerptSegment,
} from '../rules/excerpt-segments';
import { FileReviewed, type Marking } from './file-reviewed';
import type { FileOpening } from './step-files';
import { ConversationTurn } from './walkthrough-conversation';

function Segment({
  owner,
  page,
  path,
  title,
  section,
  segment,
}: {
  owner: ConversationOwner;
  page: string;
  path: string;
  title: string;
  section: string;
  segment: ExcerptSegment;
}) {
  const { preferences } = usePreferences();
  const comments = useLineComments({
    workspace: owner.workspace,
    page,
    path,
    section,
    lines: segment.lines,
    attachedOnly: true,
  });
  return (
    <>
      <DiffView
        lines={segment.lines}
        language={sourceLanguage(path)}
        wrap={preferences.lineOverflow === 'wrap'}
        fit
        {...comments}
      />
      {segment.notes.map((note, index) => (
        <Box
          key={index}
          className="border-l-2 border-brand bg-brand-soft/50"
          paddingX={4}
          paddingY={2}
        >
          <RichText text={note.title} variant="secondary" weight="semibold" />
          <RichText text={note.body} variant="secondary" />
        </Box>
      ))}
      {segment.turns.map((turn) => (
        <Box key={turn.message.id} paddingX={4} paddingY={3}>
          <ConversationTurn
            owner={owner}
            turn={turn}
            stepTitle={plainText(title)}
          />
        </Box>
      ))}
    </>
  );
}

export function StepExcerpt({
  owner,
  page,
  title,
  excerpt,
  section,
  turns,
  continues,
  review,
  marking,
  opening,
}: {
  owner: ConversationOwner;
  page: string;
  title: string;
  excerpt: WalkthroughExcerpt;
  section: string;
  turns: readonly LineTurn[];
  continues: string | undefined;
  review: GuideReview;
  marking: Marking;
  opening: FileOpening;
}) {
  const parsed = diffLines(excerpt.patch);
  const heading = documentHeading(excerpt.path);
  return (
    <Box gap={2}>
      {excerpt.caption ? (
        <RichText text={excerpt.caption} variant="secondary" />
      ) : null}
      <Card>
        <Box divider="bottom">
          <Item
            size="compact"
            title={heading.title}
            titleNumberOfLines={1}
            description={[heading.subtitle, excerptLines(excerpt), continues]
              .filter(Boolean)
              .join(' · ')}
            descriptionNumberOfLines={1}
            accessibilityLabel={`Open ${excerpt.path}`}
            action={
              <FileReviewed
                path={excerpt.path}
                review={review}
                marking={marking}
              />
            }
            {...opening.row(excerpt.path)}
          />
        </Box>
        {parsed.kind === 'text' ? (
          excerptSegments(
            parsed.lines.filter((line) => line.kind !== undefined),
            excerpt,
            turns,
          ).map((segment, index) => (
            <Segment
              key={index}
              owner={owner}
              page={page}
              path={excerpt.path}
              title={title}
              section={`${section}:${index}`}
              segment={segment}
            />
          ))
        ) : (
          <Box padding={4}>
            <Text variant="caption" tone="muted">
              These lines could not be shown.
            </Text>
          </Box>
        )}
      </Card>
    </Box>
  );
}
