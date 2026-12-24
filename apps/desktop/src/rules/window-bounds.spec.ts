import { describe, expect, it } from 'vite-plus/test';
import { restoreWindowBounds } from './window-bounds.ts';

describe('restoreWindowBounds', () => {
  const display = { x: 0, y: 0, width: 1440, height: 900 };
  const minimum = { width: 800, height: 600 };
  const state = {
    bounds: { x: 100, y: 50, width: 1000, height: 700 },
    maximized: true,
  };
  it('restores a window that fits on a connected display', () => {
    expect(restoreWindowBounds(state, [display], minimum)).toEqual(state);
  });
  it('moves a window that hangs over an edge fully onto its display', () => {
    const off = { x: 900, y: -40, width: 1000, height: 700 };
    expect(
      restoreWindowBounds({ ...state, bounds: off }, [display], minimum),
    ).toEqual({ ...state, bounds: { x: 440, y: 0, width: 1000, height: 700 } });
  });
  it('keeps a window across two displays on the one that shows most of it', () => {
    const right = { x: 1440, y: 0, width: 1200, height: 800 };
    const across = { x: 1300, y: 50, width: 1300, height: 700 };
    expect(
      restoreWindowBounds(
        { ...state, bounds: across },
        [display, right],
        minimum,
      ),
    ).toEqual({
      ...state,
      bounds: { x: 1440, y: 50, width: 1200, height: 700 },
    });
  });
  it('does not restore onto a disconnected display', () => {
    expect(
      restoreWindowBounds(
        { ...state, bounds: { ...state.bounds, x: 1600 } },
        [display],
        minimum,
      ),
    ).toBeUndefined();
  });
  it('restores a window on a display to the left of the primary display', () => {
    const left = { ...display, x: -1440 };
    const stored = { ...state, bounds: { ...state.bounds, x: -1300 } };
    expect(restoreWindowBounds(stored, [display, left], minimum)).toEqual(
      stored,
    );
  });
  it('does not restore a window below the minimum size', () => {
    expect(
      restoreWindowBounds(
        { ...state, bounds: { ...state.bounds, width: 700 } },
        [display],
        minimum,
      ),
    ).toBeUndefined();
    expect(
      restoreWindowBounds(
        { ...state, bounds: { ...state.bounds, width: 700 } },
        [display],
        { width: 700, height: 600 },
      ),
    ).toEqual({
      bounds: { x: 100, y: 50, width: 700, height: 700 },
      maximized: true,
    });
  });
});
