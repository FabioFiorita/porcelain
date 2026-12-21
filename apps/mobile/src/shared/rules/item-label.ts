export function itemAccessibilityLabel({
  title,
  description,
  accessibilityLabel,
  hasAdditionalContent,
  canBeBusy = false,
}: {
  title: string;
  description?: string | undefined;
  accessibilityLabel?: string | undefined;
  hasAdditionalContent: boolean;
  canBeBusy?: boolean;
}): string | undefined {
  return (
    accessibilityLabel ??
    (hasAdditionalContent && !canBeBusy
      ? undefined
      : [title, description].filter(Boolean).join('. '))
  );
}
