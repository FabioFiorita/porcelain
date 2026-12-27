import { useState, type ComponentRef, type ReactNode } from 'react';
import { ScrollView } from 'react-native';
import { Box } from '../../../components/ui/box';
import type { KeyboardScroller } from '../../../components/ui/keyboard-reveal';
import { useWalkthroughOffset } from '../store';

export function Column({
  place,
  overlay,
  children,
}: {
  place: string;
  overlay?: ReactNode;
  children: (scroller: KeyboardScroller) => ReactNode;
}) {
  const { initial, remember } = useWalkthroughOffset(place);
  const [scroll, setScroll] = useState<ComponentRef<typeof ScrollView> | null>(
    null,
  );
  return (
    <Box className="flex-1" surface="background" collapsable={false}>
      <ScrollView
        ref={setScroll}
        className="flex-1"
        contentInsetAdjustmentBehavior="automatic"
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentOffset={{ x: 0, y: initial }}
        scrollEventThrottle={100}
        onScroll={(event) => remember(event.nativeEvent.contentOffset.y)}
        contentContainerClassName="w-full max-w-3xl self-center gap-6 px-4 pt-5 pb-10"
      >
        {children(scroll)}
      </ScrollView>
      {overlay}
    </Box>
  );
}
