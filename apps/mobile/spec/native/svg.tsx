import type { ReactNode } from 'react';

function Part({ children }: { children?: ReactNode }) {
  return <>{children}</>;
}

export default function Svg({ children }: { children?: ReactNode }) {
  return <svg aria-hidden="true">{children}</svg>;
}

export const G = Part;
export const Line = Part;
export const Path = Part;
export const Polygon = Part;

export function SvgAst() {
  return null;
}

export function parse() {
  return null;
}
