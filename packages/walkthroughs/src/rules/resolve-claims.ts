import type {
  ClaimDraft,
  ClaimedFile,
  ClaimFacts,
  ClaimPlace,
  ClaimPlaceDraft,
  ClaimSources,
  ReviewClaim,
} from '../models/overview.ts';
import { excerptPatch } from './excerpt-patch.ts';

const WILDCARDS = /(\*\*\/|\*\*|\*)/;

function patternMatcher(pattern: string) {
  const tokens = pattern
    .split(WILDCARDS)
    .flatMap((piece) => (WILDCARDS.test(piece) ? [piece] : piece.split('')));
  const enter = (places: Set<number>, place: number) => {
    let at = place;
    while (WILDCARDS.test(tokens[at] ?? '')) places.add(at++);
    places.add(at);
  };
  return (path: string) => {
    let places = new Set<number>();
    enter(places, 0);
    for (const letter of path.split('')) {
      const next = new Set<number>();
      for (const place of places) {
        const token = tokens[place];
        if (token === '**/') {
          next.add(place);
          if (letter === '/') enter(next, place + 1);
        } else if (token === '**' || (token === '*' && letter !== '/'))
          enter(next, place);
        else if (token === letter) enter(next, place + 1);
      }
      places = next;
    }
    return places.has(tokens.length);
  };
}

function pathMatcher(pattern: string) {
  const own = pattern.replace(/^\.\//, '');
  if (own.includes('*')) return patternMatcher(own);
  return (path: string) =>
    path === own || path.startsWith(own.endsWith('/') ? own : `${own}/`);
}

function changedLines(patch: string | undefined) {
  const body = patch?.slice(patch.search(/^@@ /m)) ?? '';
  const lines = body.split('\n');
  return {
    added: lines.filter((line) => line.startsWith('+')).length,
    removed: lines.filter((line) => line.startsWith('-')).length,
  };
}

function factsOf(files: readonly ClaimedFile[]): ClaimFacts {
  const facts = {
    added: 0,
    deleted: 0,
    moved: 0,
    edited: 0,
    linesAdded: 0,
    linesRemoved: 0,
  };
  let uncounted = 0;
  for (const { status, sameContent, patch } of files) {
    if (sameContent && status === 'renamed') facts.moved += 1;
    else if (status === 'added') facts.added += 1;
    else if (status === 'deleted') facts.deleted += 1;
    else facts.edited += 1;
    if (patch === undefined && !sameContent) uncounted += 1;
    const { added, removed } = changedLines(patch);
    facts.linesAdded += added;
    facts.linesRemoved += removed;
  }
  return uncounted === 0 ? facts : { ...facts, uncounted };
}

const LONGEST_PLACE = 60;

export function resolveClaims(
  drafts: readonly ClaimDraft[],
  files: readonly ClaimedFile[],
  sources: ClaimSources,
) {
  const warnings: string[] = [];
  const left = new Map(files.map((file) => [file.path, file]));
  const bySide = {
    new: new Map(files.map((file) => [file.path, file])),
    old: new Map(files.map((file) => [file.oldPath ?? file.path, file])),
  };
  const placed = (claim: string, fallback: 'new' | 'old') => {
    return (draft: ClaimPlaceDraft): ClaimPlace => {
      const { path, start, label } = draft;
      const side = draft.side ?? fallback;
      const end = Math.max(draft.end ?? start, start);
      const patch = bySide[side].get(path)?.patch;
      const found = patch && excerptPatch(patch, { path, side, start, end });
      const text = found
        ? undefined
        : sources[side]
            .get(path)
            ?.split('\n')
            .slice(start - 1, Math.min(end, start - 1 + LONGEST_PLACE))
            .join('\n');
      if (!found && !text)
        warnings.push(
          `${claim}: ${path} line ${start} (${side}) does not exist, so it shows without code.`,
        );
      return {
        path,
        side,
        start: found ? found.start : start,
        end: found ? found.end : end,
        ...(label === undefined ? {} : { label }),
        ...(found ? { patch: found.patch } : {}),
        ...(text ? { text } : {}),
      };
    };
  };
  const take = (claim: string, patterns: readonly string[]) =>
    patterns.flatMap((pattern) => {
      const matches = pathMatcher(pattern);
      const named = files.filter(
        ({ path, oldPath }) =>
          matches(path) || (oldPath !== undefined && matches(oldPath)),
      );
      if (named.length === 0)
        warnings.push(`${claim}: no changed file matches ${pattern}`);
      return named.filter(({ path }) => left.delete(path));
    });
  const claims = drafts.map((draft): ReviewClaim => {
    const code = placed(draft.id, 'new');
    const removed = placed(draft.id, 'old');
    const own: ClaimedFile[] = [];
    const parts = draft.parts.map(({ files: patterns, lines, ...part }) => {
      const taken = take(draft.id, patterns);
      own.push(...taken);
      return {
        ...part,
        files: taken.map(({ path }) => path),
        lines: (lines ?? []).map(code),
      };
    });
    if (own.length === 0)
      warnings.push(
        `${draft.id}: it has no file of its own, because earlier claims named them all, so Porcelain does not show it.`,
      );
    return {
      id: draft.id,
      title: draft.title,
      ...(draft.says === undefined ? {} : { says: draft.says }),
      ships: draft.ships ?? true,
      facts: factsOf(own),
      parts,
      compare: (draft.compare ?? []).map(({ before, now, ...entry }) => ({
        ...entry,
        before: before.map(removed),
        now: now.map(code),
      })),
      watch: (draft.watch ?? []).map(({ lines, ...entry }) => ({
        ...entry,
        lines: (lines ?? []).map(code),
      })),
    };
  });
  return { claims, unexplained: [...left.keys()], warnings };
}
