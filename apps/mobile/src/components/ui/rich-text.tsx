import type { ComponentProps } from 'react';
import { richParts } from '@porcelain/client/walkthroughs/rules';
import { Text } from './text';

type TextProps = ComponentProps<typeof Text>;

export function RichText({
  text,
  variant = 'body',
  tone = 'default',
  weight,
  lines,
}: {
  text: string;
  variant?: TextProps['variant'];
  tone?: TextProps['tone'];
  weight?: TextProps['weight'];
  lines?: number | undefined;
}) {
  const parts = richParts(text).map((part, index) =>
    part.kind === 'code' ? (
      <Text
        key={index}
        variant={variant}
        tone={tone}
        {...(weight ? { weight } : {})}
        mark="code"
      >
        {part.text}
      </Text>
    ) : (
      part.text
    ),
  );
  return (
    <Text
      variant={variant}
      tone={tone}
      {...(weight ? { weight } : {})}
      {...(lines === undefined ? {} : { numberOfLines: lines })}
    >
      {parts}
    </Text>
  );
}
