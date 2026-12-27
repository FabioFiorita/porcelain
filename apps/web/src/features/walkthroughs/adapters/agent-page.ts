import look from './agent-page.css?inline';

const COLORS = {
  '--text': '--foreground',
  '--text-2': '--foreground-2',
  '--muted': '--muted-foreground',
  '--paper': '--card',
  '--fill': '--muted',
  '--line': '--border',
  '--line-strong': '--border-strong',
  '--accent': '--brand',
  '--good': '--add-fg',
  '--good-soft': '--add-bg',
  '--bad': '--del-fg',
  '--bad-soft': '--del-bg',
  '--warn': '--warn',
  '--warn-soft': '--warn-soft',
  '--warn-line': '--warn-border',
};

const NOT_THEIRS =
  'script, style, link, base, meta, iframe, object, embed, form, input, textarea, select, dialog';

const pageColors = () => {
  const app = getComputedStyle(document.documentElement);
  return Object.entries(COLORS)
    .map(([name, token]) => `${name}:${app.getPropertyValue(token)}`)
    .join(';');
};

export type AgentPage = { readonly title: string; readonly html: string };

export function agentPage(html: string, dark: boolean): AgentPage {
  const page = new DOMParser().parseFromString(html, 'text/html');
  const title = page.title.trim();
  for (const node of page.querySelectorAll(NOT_THEIRS)) node.remove();
  for (const node of page.querySelectorAll('[style]'))
    node.removeAttribute('style');
  for (const table of page.querySelectorAll('table')) {
    const scroller = page.createElement('div');
    scroller.className = 'table';
    table.replaceWith(scroller);
    scroller.append(table);
  }
  const style = page.createElement('style');
  style.textContent = `:root{color-scheme:${dark ? 'dark' : 'light'};${pageColors()}}${look}`;
  page.head.replaceChildren(style);
  return {
    title,
    html: `<!doctype html>${page.documentElement.outerHTML}`,
  };
}
