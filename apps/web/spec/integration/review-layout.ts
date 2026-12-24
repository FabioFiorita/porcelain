import { expect } from 'vite-plus/test';
import { page, userEvent, type Locator } from 'vite-plus/test/browser';
import { host } from './commands.ts';

function uncovered(element: Element) {
  const box = element.getBoundingClientRect();
  const hit = document.elementFromPoint(
    box.left + box.width / 2,
    box.top + box.height / 2,
  );
  return hit !== null && element.contains(hit);
}

function highlightedLines(locator: Locator) {
  return [...locator.element().querySelectorAll('diffs-container')].flatMap(
    (host) => [
      ...(host.shadowRoot?.querySelectorAll(
        '[data-code] [data-selected-line]',
      ) ?? []),
    ],
  );
}

function codeScroller(locator: Locator) {
  const scroller = locator
    .element()
    .querySelector<HTMLElement>('.overflow-auto');
  if (!scroller) throw new Error('The code content has no scroll viewport');
  return scroller;
}

function historyScroller(locator: Locator) {
  const root = locator.element();
  return (
    root.querySelector<HTMLElement>('[data-slot="scroll-area-viewport"]') ??
    root
  );
}

export const reviewLayout = {
  reportPlatform(platform: string) {
    Object.defineProperty(navigator, 'platform', {
      value: platform,
      configurable: true,
    });
    return () => Reflect.deleteProperty(navigator, 'platform');
  },
  stillMounted(locator: Locator) {
    const element = locator.element();
    return () => element.isConnected;
  },
  pressPageCorner() {
    return host.porcelainPressPageCorner();
  },
  fileHeaders(locator: Locator) {
    return [...locator.element().querySelectorAll('diffs-container')].flatMap(
      (host) =>
        [
          ...(host.shadowRoot?.querySelectorAll('[data-diffs-header]') ?? []),
        ].map((header) => header.textContent ?? ''),
    );
  },
  codeContentEdges(locator: Locator) {
    const content = locator.element().querySelector('diffs-container');
    if (!content) throw new Error('The code content has no rendered file');
    const bounds = content.getBoundingClientRect();
    return { left: bounds.left, right: bounds.right };
  },
  filenameVisible(row: Locator, filename: string) {
    const root = row.element();
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    while (node) {
      const text = node.textContent ?? '';
      if (text.endsWith(filename)) {
        const range = document.createRange();
        range.setStart(node, text.length - filename.length);
        range.setEnd(node, text.length);
        const bounds = range.getBoundingClientRect();
        let parent = node.parentElement;
        while (parent && root.contains(parent)) {
          const frame = parent.getBoundingClientRect();
          if (
            getComputedStyle(parent).overflowX !== 'visible' &&
            (bounds.left < frame.left || bounds.right > frame.right)
          )
            return false;
          parent = parent.parentElement;
        }
        return bounds.width > 0;
      }
      node = walker.nextNode();
    }
    return false;
  },
  compactCodeFrame(locator: Locator) {
    const element = codeScroller(locator);
    const style = getComputedStyle(locator.element());
    return {
      border: style.borderRightWidth,
      radius: Number.parseFloat(style.borderTopRightRadius) > 0,
      bounded: element.clientHeight <= 192,
      scrolls: element.scrollHeight > element.clientHeight,
    };
  },
  codeLineInsideFrame(locator: Locator, number: number) {
    const line = locator
      .element()
      .querySelector('diffs-container')
      ?.shadowRoot?.querySelector(`[data-line="${number}"]`);
    if (!line) return false;
    const bounds = line.getBoundingClientRect();
    const frame = codeScroller(locator).getBoundingClientRect();
    return bounds.top >= frame.top && bounds.bottom <= frame.bottom;
  },
  codeLineCursor(locator: Locator, number: number) {
    const line = locator
      .element()
      .querySelector('diffs-container')
      ?.shadowRoot?.querySelector(`[data-line="${number}"]`);
    return line ? getComputedStyle(line).cursor : undefined;
  },
  scrollHistoryToEnd(locator: Locator) {
    const viewport = historyScroller(locator);
    viewport.scrollTop = viewport.scrollHeight;
  },
  historyScrollTop: (locator: Locator) => historyScroller(locator).scrollTop,
  async openAllChanges() {
    await userEvent.keyboard('{Alt>}2{/Alt}');
    await page
      .getByRole('button', { name: 'All changes', exact: true })
      .click();
  },
  saveTabs(
    worktreeId: string,
    entries: readonly string[],
    side: readonly string[] = [],
  ) {
    localStorage.setItem(
      `porcelain.tabs.${worktreeId}`,
      JSON.stringify({
        panes: [
          { tabs: ['review', ...entries], pinned: [] },
          ...(side.length > 0 ? [{ tabs: side, pinned: [] }] : []),
        ],
        saved: true,
        focused: 0,
      }),
    );
  },
  holdDialogExit(locator: Locator) {
    const popup = locator.element();
    const held = popup.ownerDocument.createElement('style');
    popup.setAttribute('data-held-exit', '');
    held.textContent =
      '[data-held-exit][data-ending-style] { animation-duration: 600s !important; transition-duration: 600s !important; }';
    popup.ownerDocument.head.append(held);
    return () => {
      for (const animation of popup.getAnimations()) animation.finish();
      held.remove();
      popup.removeAttribute('data-held-exit');
    };
  },
  scrollCodeTo(locator: Locator, position: number) {
    codeScroller(locator).scrollTop = position;
  },
  codeOffset: (locator: Locator, content: Locator) =>
    content.element().getBoundingClientRect().top -
    codeScroller(locator).getBoundingClientRect().top,
  codeScrollTop: (locator: Locator) => codeScroller(locator).scrollTop,
  codeScrollHeight: (locator: Locator) => codeScroller(locator).scrollHeight,
  currentChangeRows(table: Locator) {
    return [
      ...table.element().querySelectorAll('button[aria-current="true"]'),
    ].map((button) => button.textContent?.replace(/\s/g, ''));
  },
  routeSteps(steps: Locator) {
    return steps.elements().map((step) => {
      const number = step.querySelector('span:nth-child(2)');
      if (!number) throw new Error('The route step has no number');
      return {
        number: number.textContent,
        current: step.getAttribute('aria-current'),
        weight: getComputedStyle(number).fontWeight,
      };
    });
  },
  reviewControlLabels(controls: Locator) {
    return controls
      .elements()
      .map((button) => button.getAttribute('aria-label'));
  },
  scrollToEnd(locator: Locator) {
    const element = locator.element();
    element.scrollTop = element.scrollHeight;
  },
  scrollReview(locator: Locator, to: 'start' | 'end') {
    const review = locator
      .element()
      .closest<HTMLElement>('[data-review-scroll]');
    if (!review) throw new Error('The review has no scroll viewport');
    review.scrollTop = to === 'end' ? review.scrollHeight : 0;
  },
  async scrollReviewUntilDrawn(region: Locator, target: Locator) {
    await expect
      .poll(() => {
        this.scrollReview(region, 'end');
        return target.query() !== null;
      })
      .toBe(true);
  },
  async commentOnLine(line: Locator) {
    await expect
      .poll(async () => {
        await line.unhover();
        await line.hover();
        return host.porcelainPressGutterUtility();
      })
      .toBe(true);
  },
  scrollTop: (locator: Locator) => locator.element().scrollTop,
  continuity(page: Locator) {
    const mounted = page.element();
    let reloaded = false;
    const observer = new MutationObserver((records) => {
      reloaded ||= records.some((record) =>
        Array.from(record.addedNodes).some(
          (node) =>
            node instanceof Element &&
            [node, ...node.querySelectorAll('[role="status"]')].some(
              (status) =>
                status.getAttribute('role') === 'status' &&
                status.getAttribute('aria-label') === 'Loading review',
            ),
        ),
      );
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return {
      read: () => ({ remounted: page.query() !== mounted, reloaded }),
      stop: () => observer.disconnect(),
    };
  },
  focus(locator: Locator) {
    locator.element().focus();
  },
  whileLeaving({ click, press = [] }: { click: Locator; press?: string[] }) {
    const tried = Promise.withResolvers<string[]>();
    const reached: string[] = [];
    const heard = ({ key }: KeyboardEvent) => void reached.push(key);
    const type = (from: Element, keys: string) => {
      const parts = keys.split('+');
      from.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: parts.at(-1) ?? '',
          ctrlKey: parts.includes('Control'),
          metaKey: parts.includes('Meta'),
          altKey: parts.includes('Alt'),
          shiftKey: parts.includes('Shift'),
          bubbles: true,
          cancelable: true,
          composed: true,
        }),
      );
    };
    const observer = new MutationObserver(() => {
      if (!document.querySelector('[data-held]')) return;
      observer.disconnect();
      document.addEventListener('keydown', heard);
      for (const from of [document.body, document.activeElement])
        if (from) for (const keys of press) type(from, keys);
      document.removeEventListener('keydown', heard);
      const target = click.query();
      if (!(target instanceof HTMLElement))
        return tried.reject(new Error('The page being left lost its control'));
      target.click();
      tried.resolve(reached);
    });
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ['data-held'],
      subtree: true,
    });
    return tried.promise;
  },
  shortcutKeys() {
    const heard: string[] = [];
    const listen = ({ key }: KeyboardEvent) => void heard.push(key);
    document.addEventListener('keydown', listen);
    return {
      read: () => heard,
      stop: () => document.removeEventListener('keydown', listen),
    };
  },
  tabInsideStrip(locator: Locator) {
    const tab = locator.element();
    const viewport = tab.closest('[role="tablist"]')?.parentElement;
    if (!viewport) return false;
    const chip = tab.getBoundingClientRect();
    const visible = viewport.getBoundingClientRect();
    return chip.left >= visible.left - 1 && chip.right <= visible.right + 1;
  },
  tabStripResized(locator: Locator) {
    const viewport = locator
      .element()
      .closest('[role="tablist"]')?.parentElement;
    if (!viewport) throw new Error('The tab has no strip viewport');
    const width = viewport.clientWidth;
    return new Promise<void>((resolve) => {
      const observer = new ResizeObserver(() => {
        if (viewport.clientWidth === width) return;
        observer.disconnect();
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      });
      observer.observe(viewport);
    });
  },
  titleLines(locator: Locator) {
    const title = locator.element();
    const lineHeight = Number.parseFloat(getComputedStyle(title).lineHeight);
    const text = document.createRange();
    text.selectNodeContents(title);
    const lines = new Set(Array.from(text.getClientRects(), (box) => box.top));
    return {
      withinThreeLines:
        title.getBoundingClientRect().height <= lineHeight * 3 + 1,
      clipped: lines.size > 3,
    };
  },
  fitsViewport(locator: Locator) {
    const button = locator.element();
    const bounds = button.getBoundingClientRect();
    return {
      insideViewport: bounds.left >= 0 && bounds.right <= window.innerWidth,
      contentFits: button.scrollWidth <= button.clientWidth,
    };
  },
  bringIntoView(locator: Locator) {
    locator.element().scrollIntoView({ block: 'center' });
  },
  separate(cards: Locator) {
    const boxes = cards.elements().map((card) => card.getBoundingClientRect());
    return !boxes.some((box, index) =>
      boxes
        .slice(index + 1)
        .some((other) => box.bottom > other.top && other.bottom > box.top),
    );
  },
  placement(cards: Locator, header: Locator) {
    const edge = header.element().getBoundingClientRect().right;
    const lefts = cards
      .elements()
      .map((card) => card.getBoundingClientRect().left);
    if (lefts.length > 0 && lefts.every((left) => left > edge)) return 'margin';
    return lefts.every((left) => left < edge) ? 'inline' : 'mixed';
  },
  reachable(locator: Locator) {
    const element = locator.element();
    element.scrollIntoView({ block: 'center' });
    return uncovered(element);
  },
  holds(container: Locator, locator: Locator) {
    const outer = container.element();
    const frame = outer.getBoundingClientRect();
    const box = locator.element().getBoundingClientRect();
    return {
      inside:
        box.left >= frame.left &&
        box.right <= frame.right &&
        box.right <= window.innerWidth,
      fits: outer.scrollWidth <= outer.clientWidth,
    };
  },
  paneWidth(locator: Locator) {
    return (
      locator
        .element()
        .closest('[aria-label="Review walkthrough"]')
        ?.getBoundingClientRect().width ?? 0
    );
  },
  hasAnchor(locator: Locator) {
    return locator.query() !== null;
  },
  highlightedCode(locator: Locator) {
    return highlightedLines(locator)
      .map((line) => line.textContent)
      .join('\n');
  },
  highlightVisible(locator: Locator) {
    return highlightedLines(locator).some((line) => {
      const box = line.getBoundingClientRect();
      return box.top >= 0 && box.bottom <= window.innerHeight;
    });
  },
};
