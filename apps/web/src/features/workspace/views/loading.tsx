import {
  createContext,
  type ReactNode,
  Suspense,
  useContext,
  useDeferredValue,
  useState,
} from 'react';
import { useAtomValue } from '@effect/atom-react';
import { waitedLong } from '../store';

export const AlreadyRead = createContext(false);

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
  const alreadyRead = useContext(AlreadyRead);
  const [first] = useState(alreadyRead ? id : undefined);
  const shown = useDeferredValue(id, '');
  const settled = ready || shown === id || first === id;
  const overdue = useAtomValue(waitedLong(settled ? '' : id));
  const [apart, setApart] = useState('');
  if (overdue && apart !== id) setApart(id);
  return (
    <Suspense key={apart === id ? id : 'together'} fallback={pending}>
      {settled || apart === id ? children : pending}
    </Suspense>
  );
}
