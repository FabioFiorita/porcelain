import { Schema, Result } from 'effect';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseDocument } from 'yaml';
import { parseMarkdown } from '@tanstack/markdown/parser';
import type { BlockNode, InlineNode } from '@tanstack/markdown';
import GithubSlugger from 'github-slugger';
import { webDomains } from '../architecture/policy.ts';
import { selectorAppears } from '../architecture/feature-selectors.ts';
import { featureApiRoutes } from './feature-api-routes.ts';
import {
  webFeatureIndex,
  webPages,
} from '../.agents/skills/web-verify/scripts/features.ts';
type Page = { file: string; path: string };
type Surface = {
  name: string;
  page: 'route' | 'screen';
  features: string;
  domains: readonly string[];
  pages: ((root: string) => Page[]) | undefined;
  sources: readonly string[];
  flows?: string;
  indexed?: boolean;
};
const skipped = new Set(['node_modules', 'dist', '.vite']);
const sourceFile = /\.(?:tsx?|css|html)$/;
const entrySchema = Schema.Struct({
  route: Schema.optional(Schema.String.check(Schema.isStartingWith('/'))),
  screen: Schema.optional(Schema.String.check(Schema.isStartingWith('/'))),
  shell: Schema.optional(Schema.Literal('desktop')),
  selectors: Schema.Array(Schema.NonEmptyString).check(Schema.isMinLength(1)),
  tests: Schema.Array(Schema.NonEmptyString),
  api: Schema.Array(
    Schema.String.check(
      Schema.isPattern(/^(?:GET|POST|PUT|PATCH|DELETE) \/api\/\S*$/, {
        expected:
          'an api entry is METHOD /api/<path> with the route parameters the contract names, because the map must call the declared contract',
      }),
    ),
  ),
});
type Entry = Omit<typeof entrySchema.Type, 'selectors'> & {
  file: string;
  selectors: readonly string[];
};
function filesUnder(root: string, folder: string): string[] {
  const absolute = join(root, folder);
  if (!existsSync(absolute)) return [];
  if (!statSync(absolute).isDirectory()) return [folder];
  return readdirSync(absolute, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory())
      return skipped.has(entry.name) ? [] : filesUnder(root, path);
    return [path];
  });
}
const web: Surface = {
  name: 'web',
  page: 'route',
  features: '.agents/skills/web-verify/features',
  domains: [...webDomains, 'app'],
  pages: undefined,
  sources: [],
  indexed: true,
};
const desktop: Surface = {
  name: 'desktop',
  page: 'route',
  features: '.agents/skills/desktop-verify/features',
  domains: ['app', 'projects', 'access'],
  pages: undefined,
  sources: ['apps/desktop/src', 'apps/web/src', 'packages/client/src'],
  flows: 'apps/desktop/spec/e2e',
};
function expoScreens(
  root: string,
  folder: string,
  inside: string[] = [],
): Page[] {
  return readdirSync(join(root, folder, ...inside), {
    withFileTypes: true,
  }).flatMap((entry) => {
    if (entry.isDirectory())
      return expoScreens(root, folder, [...inside, entry.name]);
    const stem = entry.name.replace(/\.(?:ios|android)?\.?tsx?$/, '');
    if (
      !/\.tsx?$/.test(entry.name) ||
      stem === '_layout' ||
      stem === '+native-intent'
    )
      return [];
    const segments = [...inside, stem].filter(
      (segment) => !/^\(.+\)$/.test(segment) && segment !== 'index',
    );
    return [
      {
        file: [folder, ...inside, entry.name].join('/'),
        path: `/${segments.join('/')}`,
      },
    ];
  });
}
const mobile: Surface = {
  name: 'mobile',
  page: 'screen',
  features: '.agents/skills/mobile-verify/features',
  domains: [...webDomains, 'app'],
  pages: (root) => expoScreens(root, 'apps/mobile/src/app'),
  sources: ['apps/mobile/src', 'packages/client/src'],
};
const surfaces: readonly Surface[] = [web, desktop, mobile];
export function frontmatter(text: string): unknown {
  const match = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (match === null) return undefined;
  const document = parseDocument(match[1] ?? '');
  return document.errors.length > 0 ? undefined : document.toJS();
}
type MarkdownNode = BlockNode | InlineNode;
type MarkdownEntry = { node: MarkdownNode; context: string };
function headingText(node: MarkdownNode): string {
  if (node.type === 'text' || node.type === 'inlineCode') return node.value;
  if (node.type === 'image') return node.alt;
  return 'children' in node ? node.children.map(headingText).join('') : '';
}
function markdownNodes(
  node: MarkdownNode,
  context = headingText(node),
): MarkdownEntry[] {
  const nested =
    node.type === 'table'
      ? [node.header, ...node.rows].flatMap((row) => {
          const children = row.flatMap((cell) => cell.children);
          const text = children.map(headingText).join(' ');
          return children.flatMap((child) => markdownNodes(child, text));
        })
      : node.type === 'list' || node.type === 'footnotes'
        ? node.items.flatMap((item) =>
            item.children.flatMap((child) => markdownNodes(child)),
          )
        : 'children' in node
          ? node.children.flatMap((child) => markdownNodes(child, context))
          : [];
  return [{ node, context }, ...nested];
}
export function markdown(root: string, file: string) {
  const source = readFileSync(resolve(root, file), 'utf8');
  const body = source.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, '');
  const nodes = parseMarkdown(body, { allowHtml: true }).children.flatMap(
    (node) => markdownNodes(node),
  );
  const links = nodes.flatMap(({ node, context }) => {
    const url =
      node.type === 'link'
        ? node.href
        : node.type === 'image'
          ? node.src
          : undefined;
    return url === undefined ? [] : [{ url, context }];
  });
  const slugger = new GithubSlugger();
  const headings = new Set(
    nodes.flatMap(({ node }) =>
      node.type === 'heading' ? [slugger.slug(headingText(node))] : [],
    ),
  );
  const code = nodes.flatMap(({ node }) =>
    node.type === 'inlineCode' ? [node.value] : [],
  );
  return { links, headings, code };
}
export function markdownLinkProblems(
  root: string,
  files: readonly string[],
): string[] {
  const documents = new Map<string, ReturnType<typeof markdown>>();
  const document = (file: string) => {
    const found = documents.get(file) ?? markdown(root, file);
    documents.set(file, found);
    return found;
  };
  const problems: string[] = [];
  for (const file of files) {
    for (const { url } of document(file).links) {
      if (/^(?:[a-z][a-z\d+.-]*:|\/)/i.test(url)) continue;
      const hash = url.indexOf('#');
      const path = hash < 0 ? url : url.slice(0, hash);
      const fragment = hash < 0 ? undefined : url.slice(hash + 1);
      let target: string;
      let anchor: string | undefined;
      try {
        const decodedPath = decodeURIComponent(path.split('?')[0] ?? '');
        target =
          decodedPath === ''
            ? resolve(root, file)
            : resolve(root, dirname(file), decodedPath);
        anchor =
          fragment === undefined ? undefined : decodeURIComponent(fragment);
      } catch {
        problems.push(
          `${file}: link "${url}" has invalid URL encoding; encode its path and anchor correctly because verification must resolve the destination`,
        );
        continue;
      }
      if (
        !existsSync(target) ||
        (!statSync(target).isFile() &&
          (anchor !== undefined || !statSync(target).isDirectory()))
      ) {
        problems.push(
          `${file}: link "${url}" targets a missing file; use an existing file because verification must reach its instructions`,
        );
      } else if (anchor && !document(target).headings.has(anchor)) {
        problems.push(
          `${file}: link "${url}" targets a missing heading anchor "#${anchor}"; use the heading's GitHub slug because verification must reach the named section. Only ATX (#) headings are recognized; Setext headings are unsupported.`,
        );
      }
    }
  }
  return problems;
}
function indexedEntries(
  root: string,
  surface: Surface,
  files: readonly string[],
  problems: string[],
): Entry[] {
  let pages: ReturnType<typeof webPages>;
  try {
    pages = webPages(root);
  } catch (error) {
    problems.push(
      `${webFeatureIndex}: it exports features, each route naming its features with optional shell, tests and api; correct it because verification reads the index to reach and exercise each feature: ${error instanceof Error ? error.message : String(error)}`,
    );
    return [];
  }
  const found: Entry[] = [];
  for (const [route, page] of Object.entries(pages)) {
    if (Object.keys(page).length === 0)
      problems.push(
        `${webFeatureIndex}: route ${route} names no feature; name the features on that page, because every rendered page needs a verification entry point`,
      );
    for (const [feature, entry] of Object.entries(page)) {
      const at = `${surface.features}/${feature}.md`;
      if (found.some((other) => other.file === at))
        problems.push(
          `${webFeatureIndex}: feature ${feature} is also named under route ${route}; keep it under the one route it lives on, because verification starts each feature from a single page`,
        );
      else if (!files.includes(`${feature}.md`))
        problems.push(
          `${webFeatureIndex}: feature ${feature} has no map file ${at}; write it or remove the entry, because verification reads the map to drive the feature`,
        );
      else found.push({ ...entry, route, selectors: [], file: at });
    }
  }
  const named = new Set(found.map((entry) => entry.file));
  for (const file of files)
    if (!named.has(`${surface.features}/${file}`))
      problems.push(
        `${surface.features}/${file}: no route in ${webFeatureIndex} names this feature; add it under the route it lives on, because the index is how verification reaches the feature`,
      );
  return found;
}
function frontmatterEntries(
  root: string,
  surface: Surface,
  files: readonly string[],
  problems: string[],
): Entry[] {
  const found: Entry[] = [];
  for (const file of files) {
    const at = `${surface.features}/${file}`;
    const data = frontmatter(readFileSync(join(root, at), 'utf8'));
    const parsed = Schema.decodeUnknownResult(entrySchema, {
      onExcessProperty: 'error',
      errors: 'all',
    })(data);
    if (!Result.isSuccess(parsed)) {
      problems.push(
        `${at}: its frontmatter holds route or screen, optional shell, selectors, tests and api; correct the metadata because verification reads these fields to reach and exercise the feature: ${parsed.failure.message}`,
      );
      continue;
    }
    if (surface.name !== 'mobile' && parsed.success.tests.length === 0) {
      problems.push(
        `${at}: its frontmatter holds at least one test, because web and desktop features have automated journeys.`,
      );
      continue;
    }
    found.push({
      ...parsed.success,
      file: at,
    });
  }
  return found;
}
function entries(root: string, surface: Surface, problems: string[]): Entry[] {
  const folder = join(root, surface.features);
  if (!existsSync(folder)) {
    problems.push(
      `${surface.features}: the ${surface.name} feature map folder is missing; create it with the surface's feature maps, because verification needs a discoverable path into each feature`,
    );
    return [];
  }
  const name = new RegExp(
    `^(?:${surface.domains.join('|')})\\.[a-z]+(?:-[a-z]+)*\\.md$`,
  );
  const files = readdirSync(folder)
    .toSorted()
    .filter((file) => file !== 'README.md')
    .filter((file) => {
      if (name.test(file)) return true;
      problems.push(
        `${surface.features}/${file}: a map file is <domain>.<capability>.md with <domain> one of ${surface.domains.join(', ')}, because the filename identifies the feature owner for verification`,
      );
      return false;
    });
  const found = (surface.indexed ? indexedEntries : frontmatterEntries)(
    root,
    surface,
    files,
    problems,
  );
  if (found.length === 0)
    problems.push(
      `${surface.features}: the ${surface.name} feature map is empty; add a valid feature map, because verification needs at least one executable journey for this surface`,
    );
  const readme = join(folder, 'README.md');
  const indexLinks = existsSync(readme)
    ? markdown(root, `${surface.features}/README.md`).links
    : [];
  for (const entry of found) {
    const file = entry.file.slice(surface.features.length + 1);
    const links = indexLinks.filter((link) => link.url === file);
    if (links.length === 0)
      problems.push(
        `${surface.features}/README.md: the index links every map file, and ${file} is missing from it; add its link because the index is the discovery path for verification`,
      );
    for (const link of links)
      if (/\(desktop\)/.test(link.context) !== (entry.shell === 'desktop'))
        problems.push(
          `${surface.features}/README.md: link "${file}" has a desktop tag that disagrees with shell: ${entry.shell ?? 'absent'} in ${entry.file}; match the map's shell because the index must identify the surface to drive`,
        );
  }
  return found;
}
function surfaceProblems(
  root: string,
  surface: Surface,
  routes: readonly string[],
): string[] {
  const problems: string[] = [];
  const mapped = entries(root, surface, problems);
  const pages = surface.pages?.(root);
  if (pages !== undefined) {
    const paths = new Set(pages.map((page) => page.path));
    const pageOf = (entry: Entry) =>
      surface.page === 'screen' ? entry.screen : entry.route;
    for (const entry of mapped)
      if (
        (surface.page === 'screen' ? entry.route : entry.screen) !== undefined
      )
        problems.push(
          `${entry.file}: a ${surface.name} map file names its page as ${surface.page}; use that field because the surface's router determines how verification reaches the page`,
        );
      else if (pageOf(entry) === undefined)
        problems.push(
          `${entry.file}: ${surface.page} names the page this feature lives on; set it because verification needs an entry point in the surface's router`,
        );
      else if (!paths.has(pageOf(entry) ?? ''))
        problems.push(
          `${entry.file}: ${surface.page} ${pageOf(entry) ?? ''} is no page under the routes folder (${[...paths].join(', ')}); name an existing page because verification must navigate to a rendered route`,
        );
    const named = new Set(mapped.map(pageOf));
    for (const page of pages)
      if (!named.has(page.path))
        problems.push(
          `${page.file}: it renders the page at ${page.path}, which no ${surface.name} map file names as its ${surface.page}; write the map file of a feature on that page, because every rendered page needs a verification entry point. ${surface.page === 'screen' ? 'A _layout or +native-intent file needs none.' : '__root and a layout route, whose folder holds child routes and whose page is its index, need none.'}`,
        );
  }
  if (surface.flows !== undefined) {
    const named = new Set(mapped.flatMap((entry) => entry.tests));
    for (const flow of filesUnder(root, surface.flows))
      if (flow.endsWith('.e2e.ts') && !named.has(flow))
        problems.push(
          `${flow}: it tests a native ${surface.name} feature that no ${surface.name} map file names in its tests; add it to the tests of the map file of the feature it proves, or write that map file, because native journeys must be discoverable beside their feature instructions.`,
        );
  }
  const sources = surface.sources
    .flatMap((folder) => filesUnder(root, folder))
    .filter((file) => sourceFile.test(file))
    .map((file) => readFileSync(join(root, file), 'utf8'));
  for (const entry of mapped) {
    for (const selector of entry.selectors)
      if (!sources.some((source) => selectorAppears(source, selector)))
        problems.push(
          `${entry.file}: selector "${selector}" appears nowhere as a quoted literal or on word boundaries in ${surface.sources.join(', ')}; name a test id or accessible name the app renders so the map can drive it`,
        );
    for (const test of entry.tests)
      if (!existsSync(join(root, test)))
        problems.push(
          `${entry.file}: test ${test} does not exist; name an existing test because verification must point to runnable evidence`,
        );
    for (const api of entry.api)
      if (!routes.includes(api))
        problems.push(
          `${entry.file}: api ${api} is no endpoint declared in packages/contracts; use its exact method and parameter names because the server contract owns the callable API`,
        );
  }
  return problems;
}
export function featureMapProblems(root: string): string[] {
  const routes = featureApiRoutes();
  const files = [
    ...surfaces.map((surface) => surface.features),
    '.agents/skills/server-verify/features',
  ]
    .flatMap((folder) => filesUnder(root, folder))
    .filter((file) => file.endsWith('.md'));
  return [
    ...surfaces.flatMap((surface) => surfaceProblems(root, surface, routes)),
    ...markdownLinkProblems(root, files),
  ];
}
if (import.meta.main) {
  const started = performance.now();
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const problems = featureMapProblems(root);
  for (const problem of problems) process.stderr.write(`${problem}\n`);
  process.stdout.write(
    `Feature maps: ${problems.length} problems across ${surfaces.map((surface) => surface.name).join(', ')} in ${Math.round(performance.now() - started)} ms.\n`,
  );
  process.exitCode = problems.length > 0 ? 1 : 0;
}
