import { type ReactNode, Suspense, useDeferredValue } from 'react';

export function Loading({
  id,
  pending,
  children,
}: {
  id: string;
  pending: ReactNode;
  children: ReactNode;
}) {
  const shown = useDeferredValue(id, '');
  return (
    <Suspense fallback={pending}>{shown === id ? children : pending}</Suspense>
  );
}
