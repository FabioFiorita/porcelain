import { expect, it } from 'vite-plus/test';
import { mountedRows, visibleRows } from './visible-rows.ts';

const rows = { count: 1000, rowHeight: 30, overscan: 10 };

it('renders the rows that fill the viewport and at least the overscan below them at the top of the list', () => {
  expect(visibleRows({ ...rows, listTop: 0, viewportHeight: 600 })).toEqual({
    start: 0,
    end: 30,
  });
});

it('renders at least the overscan on both sides of the rows scrolled into view', () => {
  expect(visibleRows({ ...rows, listTop: -3000, viewportHeight: 600 })).toEqual(
    { start: 90, end: 130 },
  );
});

it.each([
  { scrolled: 'to the start of the step', listTop: -3005 },
  { scrolled: 'a few pixels', listTop: -3100 },
  { scrolled: 'most of the step', listTop: -3290 },
])(
  'keeps the same rows while a scroll moves $scrolled within one overscan step',
  ({ listTop }) => {
    expect(visibleRows({ ...rows, listTop, viewportHeight: 600 })).toEqual({
      start: 90,
      end: 140,
    });
  },
);

it('moves the rows by one overscan step once a scroll crosses it', () => {
  expect(visibleRows({ ...rows, listTop: -3300, viewportHeight: 600 })).toEqual(
    { start: 100, end: 140 },
  );
});

it('counts rows from where the list starts below content above it', () => {
  expect(visibleRows({ ...rows, listTop: 120, viewportHeight: 600 })).toEqual({
    start: 0,
    end: 30,
  });
});

it('never renders past the last loaded row', () => {
  expect(
    visibleRows({ ...rows, listTop: -29_700, viewportHeight: 600 }),
  ).toEqual({ start: 980, end: 1000 });
});

it('renders nothing when the list is far below the viewport', () => {
  expect(visibleRows({ ...rows, listTop: 5000, viewportHeight: 600 })).toEqual({
    start: 0,
    end: 0,
  });
});

it('keeps the selected row and its neighbours mounted after they scroll out of view', () => {
  expect(mountedRows({ start: 90, end: 94 }, 20, 1000)).toEqual([
    19, 20, 21, 90, 91, 92, 93,
  ]);
});

it('mounts only the visible rows when nothing is selected', () => {
  expect(mountedRows({ start: 0, end: 3 }, -1, 1000)).toEqual([0, 1, 2]);
});

it('does not mount neighbours past either end of the list', () => {
  expect(mountedRows({ start: 5, end: 6 }, 0, 1)).toEqual([0, 5]);
});
