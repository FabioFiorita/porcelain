import type {
  WalkthroughContent,
  WalkthroughDraft,
  WalkthroughExcerpt,
  WalkthroughStop,
} from '../models/guide.ts';
import { walkthroughVersionSchema } from '../models/guide.ts';
import type {
  WalkthroughEvidence,
  WalkthroughJob,
} from '../models/walkthrough.ts';
import { excerptPatch } from './excerpt-patch.ts';

type DraftStop = WalkthroughDraft['stops'][number];

const NOTES_PER_STOP = 2;

function withUniqueTitles(
  stops: readonly WalkthroughStop[],
): WalkthroughStop[] {
  const taken = new Set(stops.map((stop) => stop.title));
  const seen = new Set<string>();
  return stops.map((stop) => {
    if (!seen.has(stop.title)) {
      seen.add(stop.title);
      return stop;
    }
    let number = 2;
    while (taken.has(`${stop.title} (${number})`)) number += 1;
    const title = `${stop.title} (${number})`;
    taken.add(title);
    return { ...stop, title };
  });
}

function qualifyExcerpts(
  stop: DraftStop,
  job: WalkthroughJob,
  shown: Set<string>,
): WalkthroughExcerpt[] {
  let notesLeft = NOTES_PER_STOP;
  return stop.excerpts.flatMap((excerpt) => {
    const captured = excerptPatch(job.patch, excerpt);
    if (!captured) return [];
    const { start, end } = captured;
    const lines = [excerpt.path, excerpt.side, start, end].join(':');
    if (shown.has(lines)) return [];
    shown.add(lines);
    const notes = excerpt.notes
      .filter(
        (note) =>
          note.line >= start &&
          note.line <= end &&
          (note.title.trim() || note.body.trim()),
      )
      .slice(0, notesLeft);
    notesLeft -= notes.length;
    return [{ ...excerpt, ...captured, notes }];
  });
}

function qualifyAttention(
  attention: DraftStop['attention'],
): WalkthroughStop['attention'] {
  if (!attention?.note.trim()) return undefined;
  const { decision, kind, note } = attention;
  if (!decision?.question.trim()) return { kind, note };
  const options = decision.options.filter(
    (option, index, all) =>
      option.label.trim() &&
      all.findIndex((other) => other.label === option.label) === index,
  );
  return {
    kind,
    note,
    decision: {
      question: decision.question,
      options: options.length > 1 ? options : [],
    },
  };
}

function placeFiles(
  stops: readonly DraftStop[],
  excerpts: readonly (readonly WalkthroughExcerpt[])[],
  job: WalkthroughJob,
): WalkthroughStop['files'][] {
  const changed = job.files.map((file) => file.path);
  const current = new Map(
    job.files.flatMap((file) =>
      file.oldPath === undefined ? [] : [[file.oldPath, file.path] as const],
    ),
  );
  const placed = new Set(
    excerpts.flat().map(({ path }) => current.get(path) ?? path),
  );
  const named = new Set(
    stops.flatMap((stop) => stop.files.flatMap((group) => group.paths)),
  );
  return stops.map((stop) =>
    stop.files.flatMap(({ note, paths }) => {
      const owned = paths
        .flatMap((path) =>
          path.endsWith('/')
            ? changed.filter(
                (file) => file.startsWith(path) && !named.has(file),
              )
            : changed.filter((file) => file === path),
        )
        .filter((file) => {
          if (placed.has(file)) return false;
          placed.add(file);
          return true;
        });
      return owned.length === 0 ? [] : [{ note, paths: owned }];
    }),
  );
}

export function qualifyWalkthrough(
  draft: WalkthroughDraft,
  job: WalkthroughJob,
  evidence: WalkthroughEvidence,
): WalkthroughContent {
  const shown = new Set<string>();
  const excerpts = draft.stops.map((stop) => qualifyExcerpts(stop, job, shown));
  const files = placeFiles(draft.stops, excerpts, job);
  const stops = draft.stops.map((stop, index) => {
    const attention = qualifyAttention(stop.attention);
    return {
      title: stop.title,
      summary: stop.summary,
      ...(attention && { attention }),
      pictures: stop.pictures.filter((picture) =>
        evidence.assets.some((asset) => asset.id === picture.assetId),
      ),
      excerpts: excerpts[index] ?? [],
      files: files[index] ?? [],
    };
  });
  return {
    version: walkthroughVersionSchema.literal,
    title: draft.title,
    summary: draft.summary,
    facts: evidence.facts ?? [],
    stops: withUniqueTitles(stops),
  };
}
