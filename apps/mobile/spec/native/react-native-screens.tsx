import type { ReactNode } from 'react';

export function FullWindowOverlay({ children }: { children?: ReactNode }) {
  return <>{children}</>;
}

export function SafeAreaView({ children }: { children?: ReactNode }) {
  return <div>{children}</div>;
}
