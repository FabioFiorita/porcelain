import { type ReactNode, Suspense, useDeferredValue, useState } from 'react';
import { useAtomValue } from '@effect/atom-react';
import { waitedLong } from '../store';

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
  const settled = ready || shown === id;
  const overdue = useAtomValue(waitedLong(settled ? '' : id));
  const [apart, setApart] = useState('');
  if (overdue && apart !== id) setApart(id);
  return (
    <Suspense key={apart === id ? id : 'together'} fallback={pending}>
      {settled || apart === id ? children : pending}
    </Suspense>
  );
}
