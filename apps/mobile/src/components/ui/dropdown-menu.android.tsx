import { useState, type ReactElement } from 'react';
import {
  DropdownMenu,
  DropdownMenuItem,
  Host,
  RNHostView,
  Text,
} from '@expo/ui/jetpack-compose';

export function NativeDropdownMenu({
  actions,
  children,
  heading,
}: {
  actions: readonly {
    id: string;
    label: string;
    onPress: () => void;
    disabled?: boolean;
  }[];
  children: (open: () => void) => ReactElement;
  heading?: string | undefined;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <Host matchContents>
      <DropdownMenu
        expanded={expanded}
        onDismissRequest={() => setExpanded(false)}
      >
        <DropdownMenu.Trigger>
          <RNHostView matchContents>
            {children(() => setExpanded(true))}
          </RNHostView>
        </DropdownMenu.Trigger>
        <DropdownMenu.Items>
          {heading && (
            <DropdownMenuItem enabled={false} onClick={() => undefined}>
              <DropdownMenuItem.Text>
                <Text>{heading}</Text>
              </DropdownMenuItem.Text>
            </DropdownMenuItem>
          )}
          {actions.map((action) => (
            <DropdownMenuItem
              key={action.id}
              enabled={!action.disabled}
              onClick={() => {
                setExpanded(false);
                action.onPress();
              }}
            >
              <DropdownMenuItem.Text>
                <Text>{action.label}</Text>
              </DropdownMenuItem.Text>
            </DropdownMenuItem>
          ))}
        </DropdownMenu.Items>
      </DropdownMenu>
    </Host>
  );
}
