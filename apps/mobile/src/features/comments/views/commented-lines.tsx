import { ScrollView } from 'react-native';
import type { CommentAnchor } from '@porcelain/client/comments/rules';
import { Card } from '../../../components/ui/card';
import { sourceLanguage } from '../../../shared/rules/highlight-code';
import { DiffView } from '../../documents/index';
import { commentedLines } from '../rules/commented-lines';

export function CommentedLines({
  anchor,
}: {
  anchor: Extract<CommentAnchor, { kind: 'lines' }>;
}) {
  return (
    <Card>
      <ScrollView
        className="max-h-40"
        nestedScrollEnabled
        keyboardShouldPersistTaps="handled"
      >
        <DiffView
          lines={commentedLines(anchor)}
          language={sourceLanguage(anchor.path)}
          fit
        />
      </ScrollView>
    </Card>
  );
}
