import type { APIRoute, GetStaticPaths } from 'astro';
import { landscape } from '../../mural/landscape';

const pictures = {
  'outline-day': landscape('outline-day'),
  'outline-night': landscape('outline-night'),
  'painted-day': landscape('painted-day'),
  'painted-night': landscape('painted-night'),
  'open-day': landscape('painted-day', 'open'),
  'open-night': landscape('painted-night', 'open'),
};

export const getStaticPaths = (() =>
  Object.entries(pictures).map(([picture, svg]) => ({
    params: { picture },
    props: { svg },
  }))) satisfies GetStaticPaths;

export const GET: APIRoute<{ svg: string }> = ({ props }) =>
  new Response(props.svg, { headers: { 'Content-Type': 'image/svg+xml' } });
