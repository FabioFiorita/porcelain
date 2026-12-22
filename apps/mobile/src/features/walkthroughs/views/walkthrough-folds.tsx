import { useState } from 'react';
import { Box } from '../../../components/ui/box';
import { Button } from '../../../components/ui/button';
import { Card } from '../../../components/ui/card';
import { RichText } from '../../../components/ui/rich-text';
import { Text } from '../../../components/ui/text';

export type FoldedNote = {
  readonly label: string;
  readonly text: string;
  readonly quote?: string | undefined;
};

export function Folds({ notes }: { notes: readonly FoldedNote[] }) {
  const [open, setOpen] = useState<string>();
  const shown = notes.find((note) => note.label === open);
  if (notes.length === 0) return null;
  return (
    <Box gap={2}>
      <Box className="flex-row flex-wrap" gap={2}>
        {notes.map(({ label }) => (
          <Button
            key={label}
            label={label}
            variant="tonal"
            size="sm"
            expanded={label === open}
            onPress={() => setOpen(label === open ? undefined : label)}
          />
        ))}
      </Box>
      {shown ? (
        <Card variant="notice" padding={4} gap={1}>
          <RichText text={shown.text} variant="secondary" />
          {shown.quote ? (
            <Text variant="secondary" tone="muted">
              “{shown.quote}”
            </Text>
          ) : null}
        </Card>
      ) : null}
    </Box>
  );
}
