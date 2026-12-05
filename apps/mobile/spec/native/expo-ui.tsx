import type { ReactNode } from 'react';

type Labelled = {
  label?: string;
  systemImage?: string;
  children?: ReactNode;
  onPress?: () => void;
  disabled?: boolean;
};

export function Host({ children }: { children?: ReactNode }) {
  return <>{children}</>;
}

export function RNHostView({ children }: { children?: ReactNode }) {
  return <>{children}</>;
}

export function Button({
  label,
  children,
  onPress,
  disabled = false,
}: Labelled) {
  return (
    <button type="button" role="menuitem" disabled={disabled} onClick={onPress}>
      {label ?? children}
    </button>
  );
}

export function Toggle({
  label,
  isOn = false,
  onIsOnChange,
}: {
  label?: string;
  isOn?: boolean;
  onIsOnChange?: (value: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="menuitemcheckbox"
      aria-checked={isOn}
      onClick={() => onIsOnChange?.(!isOn)}
    >
      {label}
    </button>
  );
}

export function Section({
  title,
  children,
}: {
  title?: string;
  children?: ReactNode;
}) {
  return (
    <div role="group" aria-label={title}>
      {children}
    </div>
  );
}

export function Menu({
  label,
  children,
}: Omit<Labelled, 'label'> & { label?: ReactNode }) {
  return (
    <div role="menu" aria-label={typeof label === 'string' ? label : undefined}>
      {children}
    </div>
  );
}

function Items({ children }: { children?: ReactNode }) {
  return <div role="menu">{children}</div>;
}

function Trigger({ children }: { children?: ReactNode }) {
  return <>{children}</>;
}

export const ContextMenu = Object.assign(
  ({ children }: { children?: ReactNode }) => <>{children}</>,
  { Items, Trigger, Preview: Trigger },
);

export const Text = ({ children }: { children?: ReactNode }) => (
  <span>{children}</span>
);
export const View = Host;
export const Pressable = Button;
export const DropdownMenu = Menu;
export const DropdownMenuItem = Button;

const modifier = () => ({});
export const buttonStyle = modifier;
export { modifier as disabled };
