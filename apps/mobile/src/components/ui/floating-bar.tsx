import type { ReactNode } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-screens/experimental';

export function FloatingBar({
  placement = 'bottom',
  action,
  testID,
  children,
}: {
  placement?: 'top' | 'bottom' | 'inline';
  action?: ReactNode;
  testID?: string;
  children: ReactNode;
}) {
  const bar = (
    <View
      className={`max-w-full flex-row flex-wrap items-center justify-center gap-3 rounded-3xl border border-border bg-popover py-1.5 pl-4 shadow-sm ${action ? 'pr-1.5' : 'pr-4'}`}
    >
      {children}
      {action}
    </View>
  );
  if (placement === 'inline')
    return (
      <View testID={testID} className="items-center px-4 pb-2">
        {bar}
      </View>
    );
  if (placement === 'top')
    return (
      <View
        testID={testID}
        className="absolute inset-x-0 top-2 items-center px-4"
        pointerEvents="box-none"
      >
        {bar}
      </View>
    );
  return (
    <SafeAreaView
      testID={testID}
      edges={{ bottom: true }}
      style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}
      pointerEvents="box-none"
    >
      <View className="items-center px-4 pb-4" pointerEvents="box-none">
        {bar}
      </View>
    </SafeAreaView>
  );
}
