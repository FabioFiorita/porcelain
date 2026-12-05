const glyph = { display: 'inline-block', width: 16, height: 16 };

export function SymbolView({
  accessibilityLabel,
}: {
  accessibilityLabel?: string;
}) {
  return accessibilityLabel ? (
    <span role="img" aria-label={accessibilityLabel} style={glyph} />
  ) : (
    <span aria-hidden="true" style={glyph} />
  );
}
