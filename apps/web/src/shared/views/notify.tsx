import type { ReactNode } from 'react';
import { toast, Toaster } from '@/components/ui/toast';

type Notice = {
  title: string;
  description?: ReactNode;
  type: 'success' | 'error' | 'info' | 'warning' | 'loading';
  timeout?: number;
  actionProps?: { children: string; onClick: () => void };
};

export function notify({
  title,
  description,
  type,
  timeout,
  actionProps,
}: Notice): string {
  return toast({
    title,
    description,
    type,
    ...(timeout === undefined ? {} : { duration: timeout }),
    ...(type === 'error' ? { id: title, duration: Infinity } : {}),
    ...(actionProps === undefined
      ? {}
      : {
          action: {
            label: actionProps.children,
            onAction: actionProps.onClick,
          },
        }),
  });
}

export function dismissNotice(id: string) {
  toast.dismiss(id);
}

export type CopyTarget =
  | 'address'
  | 'brief'
  | 'code'
  | 'command'
  | 'commit id'
  | 'commit message'
  | 'comments'
  | 'device ID'
  | 'draft'
  | 'fix request'
  | 'full path'
  | 'pairing link'
  | 'path'
  | 'project path'
  | 'prompt'
  | 'relative path'
  | 'step'
  | 'the command'
  | 'the log lines'
  | 'worktree path';

export function notifyCopy(target: CopyTarget, copied: boolean) {
  notify({
    title: copied ? `Copied ${target}` : `Could not copy ${target}`,
    type: copied ? 'success' : 'error',
  });
}

export function NotificationProvider({ children }: { children: ReactNode }) {
  return <Toaster>{children}</Toaster>;
}
