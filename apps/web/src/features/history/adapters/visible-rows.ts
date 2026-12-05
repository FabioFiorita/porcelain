import { useState } from 'react';
import { HISTORY_OVERSCAN_ROWS } from '@/config/limits';
import { visibleRows, type RowWindow } from '../rules/visible-rows';

function scroller(element: HTMLElement) {
  for (
    let parent = element.parentElement;
    parent !== null;
    parent = parent.parentElement
  ) {
    const { overflowY } = getComputedStyle(parent);
    if (overflowY === 'auto' || overflowY === 'scroll') return parent;
  }
  return null;
}

export function useVisibleRows(count: number, rowHeight: number) {
  const [range, setRange] = useState<RowWindow>(() =>
    visibleRows({
      count,
      rowHeight,
      listTop: 0,
      viewportHeight: typeof window === 'undefined' ? 0 : window.innerHeight,
      overscan: HISTORY_OVERSCAN_ROWS,
    }),
  );

  function list(element: HTMLElement | null) {
    if (!element) return;
    const viewport = scroller(element);
    if (!viewport) return;
    const measure = () => {
      const next = visibleRows({
        count,
        rowHeight,
        listTop:
          element.getBoundingClientRect().top -
          viewport.getBoundingClientRect().top,
        viewportHeight: viewport.clientHeight,
        overscan: HISTORY_OVERSCAN_ROWS,
      });
      setRange((current) =>
        current.start === next.start && current.end === next.end
          ? current
          : next,
      );
    };
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    viewport.addEventListener('scroll', measure, { passive: true });
    measure();
    return () => {
      observer.disconnect();
      viewport.removeEventListener('scroll', measure);
    };
  }

  return { list, start: range.start, end: Math.min(range.end, count) };
}
