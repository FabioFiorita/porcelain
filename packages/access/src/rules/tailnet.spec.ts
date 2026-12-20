import { describe, expect, it } from 'vite-plus/test';
import type { RouteState } from '@porcelain/access/models';
import { tailnetShownWhileChecking } from './tailnet.ts';

const on: RouteState = { kind: 'on', urls: ['https://laptop.tail0000.ts.net'] };

describe('tailnetShownWhileChecking', () => {
  it.each<[RouteState]>([
    [on],
    [{ kind: 'failed', reason: 'unreachable' }],
    [{ kind: 'failed', reason: 'other-server' }],
  ])('keeps showing %j while the name is asked again', (state) => {
    expect(tailnetShownWhileChecking(state)).toEqual(state);
  });

  it.each<[RouteState]>([
    [{ kind: 'off' }],
    [{ kind: 'failed', reason: 'address-unavailable' }],
  ])('shows starting from %j, since nothing was answered yet', (state) => {
    expect(tailnetShownWhileChecking(state)).toEqual({ kind: 'starting' });
  });
});
