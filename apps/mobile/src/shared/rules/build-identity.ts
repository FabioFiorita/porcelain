export function buildIdentity(variant: string | undefined) {
  switch (variant ?? 'development') {
    case 'production':
      return {
        name: 'Porcelain',
        bundleIdentifier: 'com.fabiofiorita.porcelain',
        scheme: 'porcelain',
      };
    case 'development':
      return {
        name: 'Porcelain Dev',
        bundleIdentifier: 'com.fabiofiorita.porcelain.dev',
        scheme: 'porcelain.dev',
      };
    default:
      throw new Error(`Unknown mobile build variant: ${variant}`);
  }
}
