import type {
  WalkthroughBlock,
  WalkthroughBlockRequest,
} from '../models/blocks.ts';
import type { ConversationMessage } from '../models/coding-conversation.ts';
import type {
  WalkthroughContent,
  WalkthroughDraft,
  WalkthroughEvidence,
  WalkthroughJob,
} from '../models/walkthrough.ts';
import { capturedDiffHunk } from './captured-excerpt.ts';

function withUniqueTitles<Stop extends { readonly title: string }>(
  stops: readonly Stop[],
): Stop[] {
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

function qualifyBlock(
  block: WalkthroughBlockRequest,
  job: WalkthroughJob,
  evidence: WalkthroughEvidence,
  covered: ReadonlySet<string>,
  shownLines: Set<string>,
): { block: WalkthroughBlock; paths: readonly string[] } | undefined {
  switch (block.kind) {
    case 'diff_excerpt': {
      const file = job.files.find(
        (item) =>
          (block.side === 'old' ? (item.oldPath ?? item.path) : item.path) ===
          block.path,
      );
      if (file === undefined) return undefined;
      const lines = [block.path, block.side, block.start, block.end].join(':');
      if (
        shownLines.has(lines) ||
        capturedDiffHunk(job.patch, block) === undefined
      )
        return undefined;
      shownLines.add(lines);
      return {
        block: {
          ...block,
          headOid: job.run.headOid,
          contentTreeOid: job.run.contentTreeOid,
        },
        paths: [file.path],
      };
    }
    case 'before_after':
      if (
        evidence.unavailable !== undefined ||
        block.before.assetId === block.after.assetId ||
        ![block.before, block.after].every((image) =>
          evidence.assets.some((asset) => asset.id === image.assetId),
        )
      )
        return undefined;
      return { block, paths: [] };
    case 'files': {
      const [first, ...rest] = block.files.filter(
        ({ path }) =>
          !covered.has(path) && job.files.some((file) => file.path === path),
      );
      if (first === undefined) return undefined;
      return {
        block: { ...block, files: [first, ...rest] },
        paths: [first.path, ...rest.map((file) => file.path)],
      };
    }
    case 'checks':
      if (
        block.headOid !== job.run.headOid ||
        evidence.unavailable !== undefined ||
        evidence.checks === undefined
      )
        return undefined;
      return { block: { ...block, ...evidence.checks }, paths: [] };
    case 'callout': {
      const { attention, comparison } = block;
      if (
        !attention.question.trim() ||
        !attention.note.trim() ||
        (comparison !== undefined &&
          (comparison.columns.length !== 2 ||
            comparison.rows.length === 0 ||
            comparison.rows.length > 6 ||
            comparison.rows.some((row) => row.length !== 2)))
      )
        return undefined;
      if (
        comparison?.implemented === undefined ||
        comparison.columns.includes(comparison.implemented)
      )
        return { block, paths: [] };
      const { implemented: _, ...shown } = comparison;
      return { block: { ...block, comparison: shown }, paths: [] };
    }
    case 'diagram': {
      const diagram = qualifyDiagram(block, job);
      return diagram === undefined ? undefined : { block: diagram, paths: [] };
    }
    case 'scenario': {
      const scenario = qualifyScenario(block, job);
      return scenario === undefined
        ? undefined
        : { block: scenario, paths: [] };
    }
  }
}

type Diagram = Extract<WalkthroughBlockRequest, { kind: 'diagram' }>;
type DiagramAnchor = NonNullable<Diagram['nodes'][number]['anchor']>;

function capturedAnchor(
  anchor: DiagramAnchor,
  job: WalkthroughJob,
): DiagramAnchor | undefined {
  const side = anchor.lines?.side ?? 'new';
  const changed = job.files.some(
    (file) =>
      (side === 'old' ? (file.oldPath ?? file.path) : file.path) ===
      anchor.path,
  );
  if (!changed) return undefined;
  if (anchor.lines === undefined) return { path: anchor.path };
  return capturedDiffHunk(job.patch, { path: anchor.path, ...anchor.lines })
    ? { path: anchor.path, lines: anchor.lines }
    : { path: anchor.path };
}

const DIAGRAM_LIMITS = {
  nodes: 12,
  edges: 20,
  id: 24,
  label: 28,
  note: 80,
  edgeLabel: 24,
  title: 80,
} as const;

const fits = (text: string | undefined, maximum: number) =>
  text === undefined || (text.trim() !== '' && text.length <= maximum);

function withinDiagramLimits(block: Diagram) {
  return (
    block.nodes.length >= 2 &&
    block.nodes.length <= DIAGRAM_LIMITS.nodes &&
    block.edges.length >= 1 &&
    block.edges.length <= DIAGRAM_LIMITS.edges &&
    fits(block.title, DIAGRAM_LIMITS.title) &&
    block.nodes.every(
      (node) =>
        fits(node.id, DIAGRAM_LIMITS.id) &&
        fits(node.label, DIAGRAM_LIMITS.label) &&
        fits(node.note, DIAGRAM_LIMITS.note) &&
        (node.anchor?.lines === undefined ||
          (node.anchor.lines.start >= 1 &&
            node.anchor.lines.end >= node.anchor.lines.start)),
    ) &&
    block.edges.every((edge) => fits(edge.label, DIAGRAM_LIMITS.edgeLabel))
  );
}

function qualifyDiagram(
  block: Diagram,
  job: WalkthroughJob,
): Diagram | undefined {
  const ids = new Set(block.nodes.map((node) => node.id));
  if (
    !withinDiagramLimits(block) ||
    ids.size !== block.nodes.length ||
    block.edges.some(
      (edge) =>
        edge.from === edge.to || !ids.has(edge.from) || !ids.has(edge.to),
    )
  )
    return undefined;
  return {
    ...block,
    nodes: block.nodes.map(({ anchor, ...node }) => {
      const kept =
        anchor === undefined ? undefined : capturedAnchor(anchor, job);
      return kept === undefined ? node : { ...node, anchor: kept };
    }),
  };
}

type Scenario = Extract<WalkthroughBlockRequest, { kind: 'scenario' }>;

const SCENARIO_LIMITS = {
  moments: 8,
  title: 90,
  who: 24,
  does: 160,
  state: 90,
} as const;

function qualifyScenario(
  block: Scenario,
  job: WalkthroughJob,
): Scenario | undefined {
  const moments = [...block.before, ...block.after];
  if (
    !fits(block.title, SCENARIO_LIMITS.title) ||
    block.after.length < 2 ||
    block.after.length > SCENARIO_LIMITS.moments ||
    block.before.length > SCENARIO_LIMITS.moments ||
    !moments.every(
      (moment) =>
        fits(moment.who, SCENARIO_LIMITS.who) &&
        fits(moment.does, SCENARIO_LIMITS.does) &&
        fits(moment.state, SCENARIO_LIMITS.state),
    )
  )
    return undefined;
  const anchored = ({ anchor, ...moment }: Scenario['after'][number]) => {
    const kept = anchor === undefined ? undefined : capturedAnchor(anchor, job);
    return kept === undefined ? moment : { ...moment, anchor: kept };
  };
  return {
    ...block,
    before: block.before.map(anchored),
    after: block.after.map(anchored),
  };
}

const MAP_LIMITS = { cards: 9, links: 14 } as const;

function qualifyMap(
  map: WalkthroughDraft['map'],
  steps: number,
): WalkthroughContent['map'] {
  if (map === undefined) return undefined;
  const cards = [
    ...new Map(map.cards.map((card) => [card.id, card])).values(),
  ].slice(0, MAP_LIMITS.cards);
  if (cards.length < 2) return undefined;
  const ids = new Set(cards.map((card) => card.id));
  return {
    cards: cards.map(({ step, ...card }) =>
      step !== undefined && step >= 1 && step <= steps
        ? { ...card, step }
        : card,
    ),
    links: map.links
      .filter(({ from, to }) => from !== to && ids.has(from) && ids.has(to))
      .slice(0, MAP_LIMITS.links),
  };
}

const spoken = (text: string) =>
  text
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
const SHORTEST_QUOTE = 8;

type Choice = NonNullable<WalkthroughDraft['stops'][number]['choice']>;

function qualifyChoice(
  choice: Choice | undefined,
  said: readonly string[],
): Choice | undefined {
  if (choice === undefined || !choice.text.trim()) return undefined;
  const quote = spoken(choice.quote ?? '');
  const found =
    quote.length >= SHORTEST_QUOTE && said.some((text) => text.includes(quote));
  if (choice.by === 'you' && !found)
    return { by: 'unconfirmed', text: choice.text };
  return choice.by === 'you' ? choice : { by: choice.by, text: choice.text };
}

const written = (text: string | undefined) =>
  text === undefined || !text.trim() ? undefined : text;

function fileOwner(owners: ReadonlyMap<string, Set<string>>, path: string) {
  let key = path;
  while (key) {
    const owner = owners.get(key);
    if (owner) return owner;
    key = key.slice(0, key.lastIndexOf('/', key.length - 2) + 1);
  }
  return undefined;
}

export function qualifyWalkthrough(
  content: WalkthroughDraft,
  job: WalkthroughJob,
  evidence: WalkthroughEvidence,
  conversation: readonly ConversationMessage[],
): WalkthroughContent {
  const said = conversation
    .filter((message) => message.speaker === 'developer')
    .map((message) => spoken(message.text));
  const covered = new Set<string>();
  const shownLines = new Set<string>();
  const owners = new Map<string, Set<string>>();
  const members = content.stops.map((stop) => {
    const files = new Set<string>();
    for (const path of stop.paths ?? []) {
      if (!owners.has(path)) owners.set(path, files);
    }
    return files;
  });
  const assigned = new Set<string>();
  for (const { path } of job.files) {
    const owner = fileOwner(owners, path);
    if (owner) {
      owner.add(path);
      assigned.add(path);
    }
  }
  const stops = content.stops.map((stop, index) => {
    const qualified = stop.blocks.flatMap((block) => {
      const match = qualifyBlock(block, job, evidence, covered, shownLines);
      return match === undefined ? [] : [match];
    });
    for (const item of qualified)
      for (const path of item.paths) covered.add(path);
    const paths = members[index];
    for (const { block, paths: cited } of qualified) {
      const anchors =
        block.kind === 'diagram'
          ? block.nodes.flatMap((node) =>
              node.anchor ? [node.anchor.path] : [],
            )
          : block.kind === 'scenario'
            ? block.after.flatMap(({ anchor }) => (anchor ? [anchor.path] : []))
            : [];
      for (const path of [...cited, ...anchors]) {
        if (!assigned.has(path)) {
          paths?.add(path);
          assigned.add(path);
        }
      }
    }
    const detail = written(stop.detail);
    const choice = qualifyChoice(stop.choice, said);
    const watch = written(stop.watch);
    const untested = written(stop.untested);
    return {
      title: stop.title,
      explanation: stop.explanation,
      ...(detail && { detail }),
      ...(choice && { choice }),
      ...(watch && { watch }),
      ...(untested && { untested }),
      ...(owners.size > 0 || stop.paths !== undefined
        ? { paths: [...(paths ?? [])] }
        : {}),
      blocks: qualified.map((item) => item.block),
    };
  });
  const { map: drawn, pictures, headsUp, story: told, ...prose } = content;
  const story = written(told);
  const map = qualifyMap(drawn, stops.length);
  const shown = (pictures ?? [])
    .filter((picture) =>
      evidence.assets.some((asset) => asset.id === picture.assetId),
    )
    .slice(0, 3);
  const notes = [...(evidence.facts ?? []), ...(headsUp ?? [])]
    .filter((note) => note.title.trim())
    .slice(0, 3);
  return {
    ...prose,
    ...(story && { story }),
    ...(map && { map }),
    ...(shown.length > 0 && { pictures: shown }),
    ...(notes.length > 0 && { headsUp: notes }),
    outcome:
      content.outcome === 'needs_you' &&
      !stops.some((stop) =>
        stop.blocks.some((block) => block.kind === 'callout'),
      )
        ? 'worth_knowing'
        : content.outcome,
    stops: withUniqueTitles(stops),
    stillUnclear: content.stillUnclear.slice(0, 8),
  };
}
