import type { ReactNode } from 'react';

const insets = { top: 0, right: 0, bottom: 0, left: 0 };

export function useSafeAreaInsets() {
  return insets;
}

export function SafeAreaView({ children }: { children?: ReactNode }) {
  return <div>{children}</div>;
}
