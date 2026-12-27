import {
  BRANCH,
  MERGE_REVIEW,
  ORGANIZED,
  parseEntry,
  type DocumentRef,
} from './documents';

type PageTarget =
  | { readonly kind: 'pull-request' }
  | {
      readonly kind: 'document';
      readonly document: DocumentRef;
      readonly lines?: { readonly start: number; readonly end: number };
    };

const OWN = 'porcelain:';

const decoded = (text: string) => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};

export function pageTarget(href: string): PageTarget | undefined {
  if (!href.startsWith(OWN)) return undefined;
  const [address = '', anchor = ''] = href.slice(OWN.length).split('#');
  const slash = address.indexOf('/');
  const place = slash === -1 ? address : address.slice(0, slash);
  const rest = slash === -1 ? '' : decoded(address.slice(slash + 1));
  const show = (document: DocumentRef): PageTarget => ({
    kind: 'document',
    document,
  });
  switch (place) {
    case 'pull-request':
      return { kind: 'pull-request' };
    case 'changes':
      return show(BRANCH);
    case 'organized':
      return show(ORGANIZED);
    case 'merge-review':
      return show(parseEntry(`merge-review:${rest}`) ?? MERGE_REVIEW);
    case 'diff':
      return rest ? show({ kind: 'branch-file', path: rest }) : undefined;
    case 'file': {
      if (!rest) return undefined;
      const [, first, last] = /^L(\d+)(?:-L?(\d+))?$/.exec(anchor) ?? [];
      const start = Number(first ?? 0);
      return {
        kind: 'document',
        document: { kind: 'file', path: rest },
        ...(start > 0
          ? { lines: { start, end: Math.max(start, Number(last ?? start)) } }
          : {}),
      };
    }
    default:
      return undefined;
  }
}
