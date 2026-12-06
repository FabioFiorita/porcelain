import type { ComponentType } from 'react';

let theme: 'light' | 'dark' = 'light';

export const Uniwind = {
  setTheme: (next: 'light' | 'dark' | 'system') => {
    theme = next === 'dark' ? 'dark' : 'light';
  },
  get currentTheme() {
    return theme;
  },
};

export function useUniwind() {
  return { theme, hasAdaptiveThemes: false };
}

export function withUniwind<Props extends object>(
  Component: ComponentType<Props>,
) {
  return Component;
}

export function useCSSVariable(name: string | string[]) {
  return Array.isArray(name) ? name.map(() => undefined) : undefined;
}

const resolved = {
  fontSize: 16,
  padding: 8,
  borderRadius: 8,
  color: '#0a0a0a',
  backgroundColor: '#ffffff',
};

export function useResolveClassNames() {
  return resolved;
}
