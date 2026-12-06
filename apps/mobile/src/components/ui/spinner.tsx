import { ActivityIndicator } from 'react-native';
import Animated from 'react-native-reanimated';
import { duration, pendingDelay } from './motion';

const appear = {
  animationName: { from: { opacity: 0 }, to: { opacity: 1 } },
  animationDuration: duration.base,
  animationDelay: pendingDelay,
  animationFillMode: 'backwards',
} as const;

export function Spinner({ inline = false }: { inline?: boolean }) {
  return (
    <Animated.View
      testID="spinner"
      accessibilityState={{ busy: true }}
      className={
        inline
          ? 'items-center justify-center'
          : 'grow items-center justify-center py-4'
      }
      style={appear}
    >
      <ActivityIndicator
        size="small"
        colorClassName="accent-muted-foreground"
      />
    </Animated.View>
  );
}
