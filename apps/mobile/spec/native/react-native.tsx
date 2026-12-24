import {
  useState,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react';

type AccessibilityRole =
  | 'button'
  | 'link'
  | 'header'
  | 'alert'
  | 'progressbar'
  | 'switch'
  | 'image'
  | 'checkbox'
  | 'radio'
  | 'tab'
  | 'tablist'
  | 'list'
  | 'menu'
  | 'menuitem'
  | 'search'
  | 'summary'
  | 'text'
  | 'none';

type AccessibilityState = {
  disabled?: boolean;
  checked?: boolean | 'mixed';
  selected?: boolean;
  expanded?: boolean;
  busy?: boolean;
};

type Layout = { x: number; y: number; width: number; height: number };
type LayoutEvent = { nativeEvent: { layout: Layout } };

type Accessible = {
  accessible?: boolean;
  accessibilityRole?: AccessibilityRole;
  role?: string;
  accessibilityLabel?: string;
  'aria-label'?: string;
  accessibilityHint?: string;
  accessibilityState?: AccessibilityState;
  accessibilityValue?: {
    text?: string;
    now?: number;
    min?: number;
    max?: number;
  };
  accessibilityElementsHidden?: boolean;
  accessibilityActions?: readonly { name: string; label?: string }[];
  onAccessibilityAction?: (event: {
    nativeEvent: { actionName: string };
  }) => void;
  importantForAccessibility?: string;
  'aria-hidden'?: boolean;
  testID?: string;
  nativeID?: string;
  onLayout?: (event: LayoutEvent) => void;
  children?: ReactNode;
};

const domRoles: Partial<Record<string, string>> = {
  button: 'button',
  link: 'link',
  header: 'heading',
  alert: 'alert',
  progressbar: 'progressbar',
  switch: 'switch',
  image: 'img',
  checkbox: 'checkbox',
  radio: 'radio',
  tab: 'tab',
  tablist: 'tablist',
  list: 'list',
  menu: 'menu',
  menuitem: 'menuitem',
  search: 'search',
  summary: 'group',
};

function accessible(props: Accessible) {
  const role = props.accessibilityRole ?? props.role;
  const hidden =
    props['aria-hidden'] === true ||
    props.accessibilityElementsHidden === true ||
    props.importantForAccessibility === 'no-hide-descendants';
  const state = props.accessibilityState;
  return {
    role: role === undefined ? undefined : (domRoles[role] ?? role),
    'aria-label': props.accessibilityLabel ?? props['aria-label'],
    'aria-description': props.accessibilityHint,
    'aria-disabled': state?.disabled,
    'aria-checked': state?.checked,
    'aria-selected': state?.selected,
    'aria-expanded': state?.expanded,
    'aria-busy': state?.busy,
    'aria-valuetext': props.accessibilityValue?.text,
    'aria-valuenow': props.accessibilityValue?.now,
    'aria-hidden': hidden || undefined,
    'data-testid': props.testID,
    id: props.nativeID,
  };
}

function AccessibilityActions({
  accessibilityActions,
  onAccessibilityAction,
}: Accessible) {
  if (!accessibilityActions?.length) return null;
  return (
    <div role="menu" aria-label="Accessibility actions">
      {accessibilityActions.map((action) => (
        <button
          key={action.name}
          type="button"
          role="menuitem"
          onClick={(event) => {
            event.stopPropagation();
            onAccessibilityAction?.({
              nativeEvent: { actionName: action.name },
            });
          }}
        >
          {action.label ?? action.name}
        </button>
      ))}
    </div>
  );
}

function measured(node: Element) {
  const box = node.getBoundingClientRect();
  return { x: box.left, y: box.top, width: box.width, height: box.height };
}

function hostRef<Node extends HTMLElement>(
  ref: Ref<Node> | undefined,
  onLayout: Accessible['onLayout'],
  extra: (node: Node) => object = () => ({}),
) {
  return (node: Node | null) => {
    if (node === null) return;
    Object.assign(node, {
      measure: (
        done: (
          x: number,
          y: number,
          width: number,
          height: number,
          pageX: number,
          pageY: number,
        ) => void,
      ) => {
        const box = measured(node);
        done(0, 0, box.width, box.height, box.x, box.y);
      },
      measureInWindow: (
        done: (x: number, y: number, width: number, height: number) => void,
      ) => {
        const box = measured(node);
        done(box.x, box.y, box.width, box.height);
      },
      measureLayout: (
        relativeTo: Element,
        done: (
          left: number,
          top: number,
          width: number,
          height: number,
        ) => void,
      ) => {
        const own = measured(node);
        const base = measured(relativeTo);
        done(own.x - base.x, own.y - base.y, own.width, own.height);
      },
      ...extra(node),
    });
    const observer = onLayout
      ? new ResizeObserver(() =>
          onLayout({ nativeEvent: { layout: measured(node) } }),
        )
      : undefined;
    observer?.observe(node);
    if (typeof ref === 'function') ref(node);
    else if (ref) ref.current = node;
    return () => {
      observer?.disconnect();
      if (typeof ref === 'function') ref(null);
      else if (ref) ref.current = null;
    };
  };
}

export function View({
  ref,
  ...props
}: Accessible & { ref?: Ref<HTMLDivElement> }) {
  return (
    <div ref={hostRef(ref, props.onLayout)} {...accessible(props)}>
      {props.children}
      <AccessibilityActions {...props} />
    </div>
  );
}

export function Text({
  ref,
  onPress,
  ...props
}: Accessible & { ref?: Ref<HTMLSpanElement>; onPress?: () => void }) {
  return (
    <span
      ref={hostRef(ref, props.onLayout)}
      {...accessible(props)}
      onClick={onPress}
    >
      {props.children}
    </span>
  );
}

type ScrollEvent = {
  nativeEvent: {
    contentOffset: { x: number; y: number };
    contentSize: { width: number; height: number };
    layoutMeasurement: { width: number; height: number };
  };
};

export function ScrollView({
  ref,
  children,
  onScroll,
  horizontal = false,
  ...props
}: Accessible & {
  ref?: Ref<HTMLDivElement>;
  horizontal?: boolean;
  onScroll?: (event: ScrollEvent) => void;
}) {
  return (
    <div
      ref={hostRef(ref, props.onLayout, (node) => ({
        scrollTo: ({ x = 0, y = 0 }: { x?: number; y?: number }) =>
          node.scrollTo({ left: x, top: y }),
        scrollToEnd: () => node.scrollTo({ top: node.scrollHeight }),
        flashScrollIndicators: () => undefined,
      }))}
      {...accessible(props)}
      style={{
        maxHeight: '100vh',
        overflow: 'auto',
        display: horizontal ? 'flex' : undefined,
      }}
      onScroll={(event) => {
        const node = event.currentTarget;
        onScroll?.({
          nativeEvent: {
            contentOffset: { x: node.scrollLeft, y: node.scrollTop },
            contentSize: { width: node.scrollWidth, height: node.scrollHeight },
            layoutMeasurement: {
              width: node.clientWidth,
              height: node.clientHeight,
            },
          },
        });
      }}
    >
      {children}
    </div>
  );
}

export function ActivityIndicator(props: Accessible) {
  return (
    <span
      role="progressbar"
      aria-label={props.accessibilityLabel ?? 'Loading'}
      data-testid={props.testID}
    />
  );
}

type PressState = { pressed: boolean };

export function Pressable({
  ref,
  onPress,
  onLongPress,
  disabled = false,
  children,
  ...props
}: Accessible & {
  ref?: Ref<HTMLDivElement>;
  onPress?: () => void;
  onLongPress?: () => void;
  disabled?: boolean | null;
  children?: ReactNode | ((state: PressState) => ReactNode);
}) {
  const unavailable =
    disabled === true || props.accessibilityState?.disabled === true;
  const a11y = accessible(props);
  return (
    <div
      ref={hostRef(ref, props.onLayout)}
      {...a11y}
      role={a11y.role ?? (onPress || onLongPress ? 'button' : undefined)}
      aria-disabled={unavailable || undefined}
      tabIndex={0}
      onClick={(event) => {
        if (onPress) event.stopPropagation();
        if (!unavailable) onPress?.();
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        if (onLongPress) event.stopPropagation();
        if (!unavailable) onLongPress?.();
      }}
    >
      {typeof children === 'function' ? children({ pressed: false }) : children}
      <AccessibilityActions {...props} />
    </div>
  );
}

export function TextInput({
  ref,
  accessibilityLabel,
  value,
  defaultValue,
  editable = true,
  onChangeText,
  onSubmitEditing,
  onFocus,
  onBlur,
  placeholder,
  secureTextEntry = false,
  autoFocus = false,
  multiline = false,
  testID,
}: {
  ref?: Ref<HTMLInputElement & HTMLTextAreaElement>;
  accessibilityLabel?: string;
  value?: string;
  defaultValue?: string;
  editable?: boolean;
  onChangeText?: (value: string) => void;
  onSubmitEditing?: () => void;
  onFocus?: () => void;
  onBlur?: () => void;
  placeholder?: string;
  secureTextEntry?: boolean;
  autoFocus?: boolean;
  multiline?: boolean;
  testID?: string;
}) {
  const field = {
    'aria-label': accessibilityLabel ?? placeholder,
    'data-testid': testID,
    value,
    defaultValue,
    placeholder,
    autoFocus,
    readOnly: !editable,
    onFocus,
    onBlur,
    onChange: (event: { currentTarget: { value: string } }) =>
      onChangeText?.(event.currentTarget.value),
  };
  if (multiline) return <textarea ref={hostRef(ref, undefined)} {...field} />;
  return (
    <input
      ref={hostRef(ref, undefined)}
      {...field}
      type={secureTextEntry ? 'password' : 'text'}
      onKeyDown={(event: KeyboardEvent) => {
        if (event.key === 'Enter') onSubmitEditing?.();
      }}
    />
  );
}

export function Switch({
  accessibilityLabel,
  value = false,
  disabled = false,
  onValueChange,
  testID,
}: {
  accessibilityLabel?: string;
  value?: boolean;
  disabled?: boolean;
  onValueChange?: (value: boolean) => void;
  testID?: string;
}) {
  return (
    <input
      type="checkbox"
      role="switch"
      aria-label={accessibilityLabel}
      data-testid={testID}
      checked={value}
      disabled={disabled}
      onChange={(event) => onValueChange?.(event.currentTarget.checked)}
    />
  );
}

export function Image({
  source,
  accessibilityLabel,
  onError,
  onLoad,
}: {
  source: { uri?: string } | number;
  accessibilityLabel?: string;
  onError?: () => void;
  onLoad?: () => void;
}) {
  return (
    <img
      src={typeof source === 'number' ? undefined : source.uri}
      alt={accessibilityLabel ?? ''}
      onError={onError}
      onLoad={onLoad}
    />
  );
}

type ListProps<Item> = {
  ref?: Ref<HTMLDivElement>;
  data: readonly Item[] | null | undefined;
  renderItem: (entry: { item: Item; index: number }) => ReactNode;
  keyExtractor?: (item: Item, index: number) => string;
  ListHeaderComponent?: ReactNode | (() => ReactNode);
  ListEmptyComponent?: ReactNode | (() => ReactNode);
  ListFooterComponent?: ReactNode | (() => ReactNode);
  ItemSeparatorComponent?: () => ReactElement | null;
} & Accessible;

const element = (part: ReactNode | (() => ReactNode)) =>
  typeof part === 'function' ? part() : part;

export function FlatList<Item>({
  ref,
  data,
  renderItem,
  keyExtractor = (_item, index) => String(index),
  ListHeaderComponent,
  ListEmptyComponent,
  ListFooterComponent,
  ItemSeparatorComponent,
  ...props
}: ListProps<Item>) {
  const items = data ?? [];
  return (
    <div
      ref={hostRef(ref, props.onLayout, (node) => ({
        scrollToOffset: ({ offset }: { offset: number }) =>
          node.scrollTo({ top: offset }),
        scrollToIndex: () => undefined,
        scrollToEnd: () => node.scrollTo({ top: node.scrollHeight }),
      }))}
      {...accessible(props)}
      style={{ maxHeight: '100vh', overflow: 'auto' }}
    >
      {element(ListHeaderComponent)}
      {items.length === 0
        ? element(ListEmptyComponent)
        : items.map((item, index) => (
            <div key={keyExtractor(item, index)}>
              {index > 0 && ItemSeparatorComponent ? (
                <ItemSeparatorComponent />
              ) : null}
              {renderItem({ item, index })}
            </div>
          ))}
      {element(ListFooterComponent)}
    </div>
  );
}

export function useWindowDimensions() {
  const [size] = useState(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
    scale: 3,
    fontScale: 1,
  }));
  return size;
}

const removable = { remove: () => undefined };

export const AppState = {
  currentState: 'active',
  addEventListener: () => removable,
};

export const AccessibilityInfo = {
  announceForAccessibility: () => undefined,
  isScreenReaderEnabled: () => Promise.resolve(false),
  isReduceMotionEnabled: () => Promise.resolve(false),
  addEventListener: () => removable,
};

export const Keyboard = {
  addListener: () => removable,
  dismiss: () => {
    if (document.activeElement instanceof HTMLElement)
      document.activeElement.blur();
  },
  isVisible: () => false,
  metrics: () => undefined,
};

export const BackHandler = {
  addEventListener: () => removable,
};

export const PanResponder = {
  create: () => ({ panHandlers: {} }),
};

export const PixelRatio = {
  get: () => 3,
  roundToNearestPixel: (value: number) => Math.round(value * 3) / 3,
};

export const StyleSheet = {
  absoluteFill: {},
  absoluteFillObject: {},
  hairlineWidth: 1,
  create: <Styles,>(styles: Styles) => styles,
  flatten: <Style,>(style: Style) => style,
};

export function StatusBar() {
  return null;
}

export function processColor(value: unknown) {
  return typeof value === 'string' ? 0xff000000 : null;
}

type AlertButton = {
  text?: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
};

export const Alert = {
  alert(
    title: string,
    message?: string,
    buttons: AlertButton[] = [{ text: 'OK' }],
  ) {
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'alertdialog');
    dialog.setAttribute('aria-label', title);
    const detail = document.createElement('p');
    detail.textContent = message ?? '';
    dialog.append(detail);
    for (const { text, onPress } of buttons) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = text ?? 'OK';
      button.addEventListener('click', () => {
        dialog.remove();
        onPress?.();
      });
      dialog.append(button);
    }
    document.body.append(dialog);
  },
};

export const Share = {
  share: () => Promise.resolve({ action: 'dismissedAction' }),
};

export const Linking = {
  openURL: () => Promise.resolve(true),
};
