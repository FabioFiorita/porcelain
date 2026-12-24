import { useEffect, type ReactNode } from 'react';

type Href = string | { pathname: string; params?: Record<string, unknown> };
type Params = Record<string, string | undefined>;
type Navigation = {
  action: string;
  pathname?: string;
  params?: Record<string, string>;
};

const navigations: Navigation[] = [];
let params: Params = {};
let pathname = '/';
let segments: string[] = [];

function destination(href: Href) {
  if (typeof href === 'string') return { pathname: href };
  const entries = Object.entries(href.params ?? {});
  return entries.length === 0
    ? { pathname: href.pathname }
    : {
        pathname: href.pathname,
        params: Object.fromEntries(
          entries.map(([key, value]) => [key, String(value)]),
        ),
      };
}

export function routerNavigations(): readonly Navigation[] {
  return [...navigations];
}

export function openRoute(route: {
  pathname?: string;
  params?: Params;
  segments?: string[];
  action?: string;
}) {
  navigations.length = 0;
  pathname = route.pathname ?? '/';
  params = route.params ?? {};
  segments = route.segments ?? pathname.split('/').filter(Boolean);
}

const record = (action: string) => (href?: Href) => {
  navigations.push(
    href === undefined ? { action } : { action, ...destination(href) },
  );
};

export const router = {
  push: record('push'),
  navigate: record('navigate'),
  replace: record('replace'),
  dismissTo: record('dismissTo'),
  dismissAll: () => record('dismissAll')(),
  back: () => record('back')(),
  canGoBack: () => false,
  setParams: (next: Params) => {
    params = { ...params, ...next };
  },
};

export function useRouter() {
  return router;
}

export function useLocalSearchParams() {
  return params;
}

export function useGlobalSearchParams() {
  return params;
}

export function usePathname() {
  return pathname;
}

export function useSegments() {
  return segments;
}

export function useIsFocused() {
  return true;
}

export function useFocusEffect(effect: () => void | (() => void)) {
  useEffect(effect);
}

const navigation = {
  getState: () => undefined,
  isFocused: () => true,
  setOptions: () => undefined,
  addListener: () => () => undefined,
  dispatch: () => undefined,
};

export function useNavigation() {
  return navigation;
}

export function useRoute() {
  return { key: pathname, name: pathname, params };
}

export function useRootNavigationState() {
  return {
    key: 'root',
    index: 0,
    routes: [{ key: pathname, name: pathname, params }],
  };
}

const navigationContainer = {
  current: null,
  isReady: () => true,
  getRootState: () => undefined,
  dispatch: () => undefined,
};

export function useNavigationContainerRef() {
  return navigationContainer;
}

export function usePreventRemove(
  _prevent: boolean,
  _callback?: (event: { repeat: () => void }) => void,
) {
  return () => undefined;
}

export function Redirect({ href }: { href: Href }) {
  useEffect(() => record('redirect')(href), [href]);
  return null;
}

type ScreenOptions = {
  title?: string;
  headerRight?: () => ReactNode;
  headerLeft?: () => ReactNode;
};

function Screen({
  options,
}: {
  options?: ScreenOptions | (() => ScreenOptions);
}) {
  const resolved = typeof options === 'function' ? options() : options;
  return (
    <>
      {resolved?.title ? <h1>{resolved.title}</h1> : null}
      {resolved?.headerLeft?.()}
      {resolved?.headerRight?.()}
    </>
  );
}

function Title({ children }: { children?: ReactNode }) {
  return <header>{children}</header>;
}

function Toolbar({ children }: { children?: ReactNode }) {
  return <div role="toolbar">{children}</div>;
}

function ToolbarButton({
  accessibilityLabel,
  children,
  disabled = false,
  onPress,
}: {
  accessibilityLabel?: string;
  children?: ReactNode;
  disabled?: boolean;
  onPress?: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={accessibilityLabel}
      disabled={disabled}
      onClick={onPress}
    >
      {children}
    </button>
  );
}

function ToolbarMenu({
  title,
  accessibilityLabel,
  children,
}: {
  title?: string;
  accessibilityLabel?: string;
  children?: ReactNode;
}) {
  return (
    <div role="menu" aria-label={accessibilityLabel ?? title}>
      {children}
    </div>
  );
}

function ToolbarMenuAction({
  children,
  disabled = false,
  isOn,
  onPress,
}: {
  children?: ReactNode;
  disabled?: boolean;
  isOn?: boolean;
  onPress?: () => void;
}) {
  return (
    <button
      type="button"
      role={isOn === undefined ? 'menuitem' : 'menuitemcheckbox'}
      aria-checked={isOn}
      disabled={disabled}
      onClick={onPress}
    >
      {children}
    </button>
  );
}

function SearchBar({
  placeholder,
  onChangeText,
}: {
  placeholder?: string;
  onChangeText?: (event: { nativeEvent: { text: string } }) => void;
}) {
  return (
    <input
      type="search"
      aria-label={placeholder}
      placeholder={placeholder}
      onChange={(event) =>
        onChangeText?.({ nativeEvent: { text: event.currentTarget.value } })
      }
    />
  );
}

function Protected({ children }: { children?: ReactNode }) {
  return <>{children}</>;
}

function StackNavigator() {
  return null;
}

export const Stack = Object.assign(StackNavigator, {
  Screen,
  Title,
  SearchBar,
  Protected,
  Toolbar: Object.assign(Toolbar, {
    Button: ToolbarButton,
    Menu: ToolbarMenu,
    MenuAction: ToolbarMenuAction,
  }),
});

export function ThemeProvider({ children }: { children?: ReactNode }) {
  return <>{children}</>;
}

const colors = {
  primary: '#000',
  background: '#fff',
  card: '#fff',
  text: '#000',
  border: '#ccc',
  notification: '#f00',
};
export const DefaultTheme = { dark: false, colors };
export const DarkTheme = { dark: true, colors };
