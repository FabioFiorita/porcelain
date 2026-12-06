import { View } from './react-native';

export function useSharedValue<Value>(value: Value) {
  return { value, get: () => value, set: () => undefined };
}

export function useAnimatedStyle() {
  return {};
}

export function withTiming<Value>(value: Value) {
  return value;
}

const Animated = { View };

export default Animated;
