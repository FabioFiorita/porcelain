import { type ReactNode, Suspense, useDeferredValue } from 'react';

export function Loading({
  id,
  pending,
  ready = false,
  children,
}: {
  id: string;
  pending: ReactNode;
  ready?: boolean;
  children: ReactNode;
}) {
  const shown = useDeferredValue(id, '');
  return (
    <Suspense fallback={pending}>
      {ready || shown === id ? children : pending}
    </Suspense>
  );
}
