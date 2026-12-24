import type { ReactNode, SyntheticEvent } from 'react';
import { flushSync } from 'react-dom';
import {
  HotkeysProvider,
  useDefaultHotkeysOptions,
} from '@tanstack/react-hotkeys';
import { useHotkeysEnabled } from '@/shared/hooks/use-hotkeys-enabled';
import { cn } from '@/shared/lib/utils';
import { holdKeys } from '@/shared/adapters/keys';

function refuse(event: SyntheticEvent) {
  event.preventDefault();
  event.stopPropagation();
}

const REFUSED = {
  onPointerDownCapture: refuse,
  onPointerUpCapture: refuse,
  onMouseDownCapture: refuse,
  onMouseUpCapture: refuse,
  onClickCapture: refuse,
  onKeyDownCapture: refuse,
  onKeyUpCapture: refuse,
  onSubmitCapture: refuse,
};

export function HeldPage({
  held,
  onShowNext,
  children,
}: {
  held: boolean;
  onShowNext: () => void;
  children: ReactNode;
}) {
  const defaults = useDefaultHotkeysOptions();
  const enabled = useHotkeysEnabled() && !held;
  return (
    <HotkeysProvider
      defaultOptions={{ ...defaults, hotkey: { ...defaults.hotkey, enabled } }}
    >
      <div
        ref={held ? () => holdKeys(() => flushSync(onShowNext)) : undefined}
        className={cn(
          'flex min-h-0 flex-1 flex-col transition-opacity duration-slow',
          held && 'opacity-60 delay-100',
        )}
        data-held={held ? '' : undefined}
        inert={held}
        {...(held ? REFUSED : {})}
      >
        {children}
      </div>
    </HotkeysProvider>
  );
}
