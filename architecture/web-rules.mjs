import { replacesGlobal } from './spec-globals.mjs';
import { variableOf } from './scope.mjs';
import { testOverrides } from './test-overrides.mjs';
import { posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { classify, shadcnRegistry, webPart } from './policy.ts';

const repositoryRoot = fileURLToPath(new URL('..', import.meta.url)).replaceAll(
  '\\',
  '/',
);
const webSource = 'apps/web/src/';
const reactModules = new Set(['react', 'react-dom']);
const zustandModule = /^zustand(?:\/|$)/;
const replacedUiModule =
  /^(?:cmdk(?:\/|$)|@base-ui-components\/|@base-ui\/react(?:$|\/))/;
const uiSdkModule = /^@ui-sdk\//;
const replacedRendererModule =
  /^(?:react-markdown|marked|markdown-it|micromark|unified|remark(?:-[\w-]+)?|rehype(?:-[\w-]+)?|react-syntax-highlighter|prismjs|prism-react-renderer|highlight\.js|lowlight|react-diff-viewer(?:-continued)?|react-diff-view|diff2html|react-arborist|rc-tree|react-complex-tree)(?:\/|$)/;
const pierreBrowserRenderer =
  /^(?:@pierre\/trees(?:\/|$)|@pierre\/diffs(?:\/react)?$|@tanstack\/markdown(?:\/react)?$)/;
const routerDataHooks = new Set([
  'getRouteApi',
  'useLoaderData',
  'useLoaderDeps',
  'useMatch',
  'useMatches',
  'useParams',
  'useRouteContext',
  'useRouterState',
  'useSearch',
]);

const promiseContinuations = new Set(['then', 'catch', 'finally']);

const timerGlobals = new Set(['setTimeout', 'setInterval']);
const storageGlobals = new Set(['localStorage', 'sessionStorage']);
const globalObjects = new Set(['window', 'globalThis', 'self']);
const ioGlobals = new Set([
  'window',
  'document',
  'navigator',
  'location',
  'history',
  'localStorage',
  'sessionStorage',
  'fetch',
  'WebSocket',
  'EventSource',
  'XMLHttpRequest',
  'setTimeout',
  'setInterval',
  'requestAnimationFrame',
  'console',
]);
const dialogRoles = new Set(['dialog', 'alertdialog']);
const keyTargets = new Set([...globalObjects, 'document']);
const keyEvents = new Set(['keydown', 'keyup', 'keypress']);
const historyGlobals = new Set(['history']);
const pureRuleModules =
  /^(?:@porcelain\/contracts(?:\/|$)|@porcelain\/client\/[^/]+\/rules$|effect\/(?:Schema|Redacted)$|@pierre\/diffs\/utils\/(?:parsePatchFiles|parseLineType|getFiletypeFromFileName)$)/;
const functionTypes = new Set([
  'FunctionDeclaration',
  'FunctionExpression',
  'ArrowFunctionExpression',
]);
const nativePrimitives = new Set([
  'button',
  'dialog',
  'input',
  'label',
  'progress',
  'select',
  'textarea',
]);
const shadcnNames = new Set(
  [...shadcnRegistry].map((name) =>
    name
      .split('-')
      .map((part) => part[0].toUpperCase() + part.slice(1))
      .join(''),
  ),
);
const testFunctions = new Set(['test', 'it', 'describe', 'suite']);
const caseFunctions = new Set(['test', 'it']);
const skipMembers = new Set([
  'skip',
  'only',
  'todo',
  'fails',
  'skipIf',
  'runIf',
]);
const journeyRoles = new Set(['integration-spec', 'e2e-spec']);
const journeyImports = {
  'integration-spec': {
    local: /^(?:\.\/fixtures\.tsx|\.\.\/kit\/[a-z0-9-]+\.ts)$/,
    packages: new Map([
      ['vite-plus/test', new Set(['expect', 'describe'])],
      ['vite-plus/test/browser', new Set(['page', 'userEvent'])],
    ]),
  },
  'e2e-spec': {
    local: /^(?:\.\/fixtures\.ts|\.\.\/kit\/[a-z0-9-]+\.ts)$/,
    packages: new Map(),
  },
};
const networkRoutes = new Set([
  'route',
  'routeWebSocket',
  'routeFromHAR',
  'unroute',
  'unrouteAll',
]);
const playwrightSkips = new Set([
  'fixme',
  'slow',
  'fail',
  'setTimeout',
  'configure',
]);
const retryingAssertions = new Set(['element', 'poll']);
const journeyLocatorReads = new Set([
  'querySelector',
  'querySelectorAll',
  'getElementById',
  'getElementsByClassName',
  'getElementsByName',
  'getElementsByTagName',
  'closest',
  'locator',
  'elementLocator',
  'getByTestId',
  'getByPlaceholder',
  'getByAltText',
  'getByTitle',
  'element',
  'elements',
  'query',
]);
const journeyNamedLocators = new Map([
  ['getByRole', 'options'],
  ['getByText', 'argument'],
  ['getByLabelText', 'argument'],
]);
const journeyTimers = new Set([
  'setTimeout',
  'setInterval',
  'requestAnimationFrame',
  'requestIdleCallback',
]);
const journeyWaits = /^(?:sleep|delay|wait|pause|waitForTimeout)$/i;
const journeyBypasses = new Set([
  'fetch',
  'XMLHttpRequest',
  'WebSocket',
  'EventSource',
  'document',
  'window',
  'location',
  'history',
  'localStorage',
  'sessionStorage',
  'navigator',
  'globalThis',
  'self',
]);

function importedName(specifier) {
  return specifier.imported.type === 'Identifier'
    ? specifier.imported.name
    : specifier.imported.value;
}

function objectProperty(node, key) {
  if (node?.type !== 'ObjectExpression') return undefined;
  const found = node.properties.find(
    (property) =>
      property.type === 'Property' &&
      !property.computed &&
      ((property.key.type === 'Identifier' && property.key.name === key) ||
        (property.key.type === 'Literal' && property.key.value === key)),
  );
  return found?.value;
}

function patternNode(node) {
  return (
    (node.type === 'Literal' && node.regex?.pattern !== undefined) ||
    (node.type === 'NewExpression' &&
      node.callee.type === 'Identifier' &&
      node.callee.name === 'RegExp')
  );
}

function journeyRole(context) {
  const role = webPart(webPath(context));
  return journeyRoles.has(role) ? role : undefined;
}

function journeyRule(visitors) {
  return {
    create(context) {
      const role = journeyRole(context);
      if (role === undefined) return {};
      return visitors(context, role);
    },
  };
}

function chainTop(node) {
  let current = node;
  while (
    (current.parent?.type === 'MemberExpression' &&
      current.parent.object === current) ||
    (current.parent?.type === 'CallExpression' &&
      current.parent.callee === current)
  )
    current = current.parent;
  return current;
}

function chainMembers(node) {
  const names = [];
  let current = node;
  while (
    (current.parent?.type === 'MemberExpression' &&
      current.parent.object === current) ||
    (current.parent?.type === 'CallExpression' &&
      current.parent.callee === current)
  ) {
    current = current.parent;
    if (
      current.type === 'MemberExpression' &&
      current.property.type === 'Identifier'
    )
      names.push(current.property.name);
  }
  return names;
}

function awaitedExpect(node, role) {
  if (node.callee.type !== 'Identifier' || node.callee.name !== 'expect')
    return false;
  const outer = chainTop(node).parent;
  if (
    outer?.type === 'CallExpression' &&
    outer.callee.type === 'Identifier' &&
    outer.callee.name === 'expect'
  )
    return awaitedExpect(outer, role);
  if (outer?.type !== 'AwaitExpression') return false;
  if (role === 'e2e-spec') return true;
  const members = chainMembers(node);
  return members.includes('rejects') || members.includes('resolves');
}

function expectCall(node) {
  return node?.type === 'CallExpression' &&
    node.callee.type === 'MemberExpression' &&
    !node.callee.computed &&
    node.callee.object.type === 'Identifier' &&
    node.callee.object.name === 'expect' &&
    node.callee.property.type === 'Identifier'
    ? node.callee.property.name
    : undefined;
}

function retryingMatcher(node) {
  if (node.type !== 'CallExpression' || node.callee.type !== 'MemberExpression')
    return false;
  let current = node.callee.object;
  while (current.type === 'MemberExpression') current = current.object;
  return retryingAssertions.has(expectCall(current) ?? '');
}

function enclosingFunction(context, node) {
  return context.sourceCode
    .getAncestors(node)
    .reverse()
    .find((ancestor) => functionTypes.has(ancestor.type));
}

function caseBody(node) {
  if (node.type !== 'CallExpression') return undefined;
  const root = rootName(node.callee);
  if (!caseFunctions.has(root ?? '')) return undefined;
  const body = node.arguments.at(-1);
  return body && functionTypes.has(body.type) ? body : undefined;
}

function inApp(context) {
  const path = webPath(context);
  return path.startsWith(webSource) || path.startsWith('apps/mobile/src/');
}

function webPath(context) {
  const path = context.filename.replaceAll('\\', '/');
  return path.startsWith(repositoryRoot)
    ? path.slice(repositoryRoot.length)
    : path;
}

function runtimeWeb(path) {
  return (
    (path.startsWith(webSource) ||
      path.startsWith('apps/mobile/src/') ||
      path.startsWith('packages/client/src/')) &&
    webPart(path) !== 'ui'
  );
}

function inWeb(path) {
  return path.startsWith('apps/web/') && webPart(path) !== 'ui';
}

function viewLike(path) {
  const part = webPart(path);
  return part === 'view' || part === 'shell';
}

function sourceOf(node) {
  const source = node.source;
  if (source?.type === 'Literal' && typeof source.value === 'string')
    return source.value;
  if (source?.type === 'TemplateLiteral' && source.expressions.length === 0)
    return source.quasis[0]?.value.cooked ?? undefined;
  return undefined;
}

function localTarget(path, specifier) {
  if (specifier.startsWith('@/')) return specifier.slice('@/'.length);
  if (!specifier.startsWith('.') || !path.startsWith(webSource))
    return undefined;
  return posix.join(
    posix.dirname(path.slice(webSource.length)),
    specifier.replace(/\.tsx?$/, ''),
  );
}

export function importedFrom(program, accept) {
  const locals = new Map();
  const namespaces = new Set();
  for (const statement of program.body) {
    if (statement.type !== 'ImportDeclaration') continue;
    const source = sourceOf(statement);
    if (source === undefined || !accept(source)) continue;
    for (const specifier of statement.specifiers) {
      if (specifier.type === 'ImportSpecifier')
        locals.set(
          specifier.local.name,
          specifier.imported.type === 'Identifier'
            ? specifier.imported.name
            : specifier.imported.value,
        );
      else namespaces.add(specifier.local.name);
    }
  }
  return { locals, namespaces };
}

export function calledImport(callee, imports, context) {
  if (context) {
    const identifier =
      callee.type === 'MemberExpression' ? callee.object : callee;
    if (identifier.type !== 'Identifier') return undefined;
    const binding = variableOf(context, identifier);
    if (
      binding &&
      !binding.defs.some((definition) => definition.type === 'ImportBinding')
    )
      return undefined;
  }
  if (callee.type === 'Identifier') return imports.locals.get(callee.name);
  if (
    callee.type === 'MemberExpression' &&
    !callee.computed &&
    callee.object.type === 'Identifier' &&
    imports.namespaces.has(callee.object.name) &&
    callee.property.type === 'Identifier'
  )
    return callee.property.name;
  return undefined;
}

export function styleObjects(context, node, visited = new Set()) {
  if (!node || visited.has(node)) return [];
  visited.add(node);
  if (node.type === 'Identifier')
    return styleObjects(
      context,
      variableOf(context, node)?.defs[0]?.node?.init,
      visited,
    );
  if (node.type === 'ObjectExpression')
    return [
      node,
      ...node.properties.flatMap((property) =>
        property.type === 'Property'
          ? styleObjects(context, property.value, visited)
          : styleObjects(context, property.argument, visited),
      ),
    ];
  if (node.type === 'ArrayExpression')
    return node.elements.flatMap((element) =>
      styleObjects(context, element, visited),
    );
  if (node.type === 'LogicalExpression')
    return [
      ...styleObjects(context, node.left, visited),
      ...styleObjects(context, node.right, visited),
    ];
  if (node.type === 'ConditionalExpression')
    return [
      ...styleObjects(context, node.consequent, visited),
      ...styleObjects(context, node.alternate, visited),
    ];
  return styleObjects(context, node.expression ?? node.argument, visited);
}

function methodName(callee) {
  return callee.type === 'MemberExpression' &&
    !callee.computed &&
    callee.property.type === 'Identifier'
    ? callee.property.name
    : undefined;
}

function promiseContinuationName(callee) {
  if (callee.type !== 'MemberExpression') return undefined;
  if (!callee.computed) return methodName(callee);
  return callee.property.type === 'Literal' &&
    typeof callee.property.value === 'string'
    ? callee.property.value
    : undefined;
}

function rootName(node) {
  let current = node;
  while (current?.type === 'MemberExpression') current = current.object;
  return current?.type === 'Identifier' ? current.name : undefined;
}

function globalScope(context, program) {
  let scope = context.sourceCode.getScope(program);
  while (scope.upper) scope = scope.upper;
  return scope;
}

function globalUses(context, program, names) {
  const scope = globalScope(context, program);
  const builtin = [...names].flatMap(
    (name) => scope.set.get(name)?.references ?? [],
  );
  const direct = [...scope.through, ...builtin]
    .filter((reference) => names.has(reference.identifier.name))
    .map((reference) => reference.identifier);
  const viaGlobal = [
    ...scope.through,
    ...[...globalObjects].flatMap(
      (name) => scope.set.get(name)?.references ?? [],
    ),
  ]
    .filter((reference) => globalObjects.has(reference.identifier.name))
    .map((reference) => reference.identifier.parent)
    .filter(
      (member) =>
        member?.type === 'MemberExpression' &&
        !member.computed &&
        member.property.type === 'Identifier' &&
        names.has(member.property.name),
    );
  return [...direct, ...viaGlobal];
}

function hookBan({ names, modules, allowed, message, applies = runtimeWeb }) {
  return {
    create(context) {
      const path = webPath(context);
      if (!applies(path) || allowed(path)) return {};
      let imports = { locals: new Map(), namespaces: new Set() };
      return {
        Program(program) {
          imports = importedFrom(program, (source) => modules.has(source));
        },
        CallExpression(node) {
          const name = calledImport(node.callee, imports);
          if (name !== undefined && names.has(name))
            context.report({ node, message: message(name) });
        },
      };
    },
  };
}

function never() {
  return false;
}

function viewRule(visitors) {
  return {
    create(context) {
      const path = webPath(context);
      if (!viewLike(path)) return {};
      return visitors(context, path);
    },
  };
}

function pageCode(path) {
  return (
    path.startsWith(`${webSource}app/`) ||
    webPart(path) === 'view' ||
    (path.startsWith(`${webSource}shared/`) && path.endsWith('.tsx'))
  );
}

function pageRule(visitors) {
  return {
    create(context) {
      return pageCode(webPath(context)) ? visitors(context) : {};
    },
  };
}

function stringValue(node) {
  if (node?.type === 'Literal' && typeof node.value === 'string')
    return node.value;
  if (node?.type === 'JSXExpressionContainer')
    return stringValue(node.expression);
  if (node?.type === 'TemplateLiteral' && node.expressions.length === 0)
    return node.quasis[0]?.value.cooked ?? undefined;
  return undefined;
}

export const webRules = {
  'web-icon-button-tooltip': {
    create(context) {
      if (!webPath(context).startsWith(webSource) || !inWeb(webPath(context)))
        return {};
      let imports;
      const name = (element) => {
        const node = element?.openingElement?.name;
        if (node?.type === 'JSXIdentifier')
          return imports.locals.get(node.name);
        if (
          node?.type === 'JSXMemberExpression' &&
          imports.namespaces.has(node.object.name)
        )
          return node.property.name;
        return undefined;
      };
      const attribute = (element, key) =>
        element.openingElement.attributes.find(
          (item) => item.type === 'JSXAttribute' && item.name.name === key,
        )?.value;
      const value = (node) =>
        node?.type === 'JSXExpressionContainer' ? node.expression : node;
      const labelled = (node) =>
        node &&
        node.type !== 'JSXEmptyExpression' &&
        (node.type !== 'Identifier' || node.name !== 'undefined') &&
        (node.type !== 'Literal' ||
          (typeof node.value === 'string' && node.value.trim() !== ''));
      const iconSize = (node) =>
        node?.type === 'Literal'
          ? /^icon(?:-|$)/.test(node.value)
          : node?.type === 'ConditionalExpression' &&
            (iconSize(node.consequent) || iconSize(node.alternate));
      const content = (element) =>
        element.children.some((child) =>
          child.type === 'JSXText'
            ? child.value.trim() !== ''
            : child.type === 'JSXExpressionContainer'
              ? labelled(child.expression)
              : (child.type === 'JSXElement' || child.type === 'JSXFragment') &&
                content(child),
        );
      const staticText = (element) => {
        const parts = element.children.map((child) => {
          if (child.type === 'JSXText') return child.value.replace(/\s+/g, ' ');
          if (child.type === 'JSXExpressionContainer')
            return child.expression.type === 'JSXEmptyExpression'
              ? ''
              : stringValue(child);
          if (child.type === 'JSXFragment') return staticText(child);
          if (child.type === 'JSXElement') {
            if (['Kbd', 'KbdGroup'].includes(name(child))) return '';
            const tag = child.openingElement.name;
            return tag.type === 'JSXIdentifier' && /^[a-z]/.test(tag.name)
              ? staticText(child)
              : undefined;
          }
          return undefined;
        });
        return parts.includes(undefined) ? undefined : parts.join('');
      };
      return {
        Program(program) {
          imports = importedFrom(program, (source) =>
            /(?:^|\/)components\/ui\/(?:button|input-group|tooltip|dropdown-menu|kbd)(?:\.tsx?)?$/.test(
              source,
            ),
          );
        },
        JSXElement(element) {
          if (!['Button', 'InputGroupButton'].includes(name(element))) return;
          const size = value(attribute(element, 'size'));
          if (!iconSize(size)) return;
          let trigger = false;
          let tooltip;
          for (let parent = element.parent; parent; parent = parent.parent) {
            if (functionTypes.has(parent.type)) break;
            if (
              parent.type === 'JSXAttribute' &&
              parent.name.name === 'render' &&
              name(parent.parent.parent) === 'TooltipTrigger'
            )
              trigger = true;
            if (name(parent) === 'Tooltip') {
              tooltip = parent;
              break;
            }
          }
          const popup = tooltip?.children.find(
            (child) => name(child) === 'TooltipContent' && content(child),
          );
          if (
            labelled(value(attribute(element, 'aria-label'))) &&
            trigger &&
            popup
          ) {
            const label = stringValue(attribute(element, 'aria-label'));
            const text = staticText(popup);
            if (
              label !== undefined &&
              text !== undefined &&
              label.replace(/\s+/g, ' ').trim() !== text.trim()
            )
              context.report({
                node: popup,
                message:
                  'Make an icon-only button’s static Tooltip text equal its aria-label, because sighted and screen-reader users must hear the same action name.',
              });
            return;
          }
          context.report({
            node: element.openingElement,
            message:
              'Give an icon-only button an aria-label and compose it with the shared Tooltip, TooltipTrigger render prop and TooltipContent naming its action, because keyboard and sighted mouse users need a visible label for an icon-only control.',
          });
        },
      };
    },
  },
  'web-truncated-text': {
    create(context) {
      const path = webPath(context);
      if (
        !path.startsWith(webSource) ||
        !pageCode(path) ||
        path === 'apps/web/src/shared/views/truncated-text.tsx'
      )
        return {};
      const reported = new Set();
      const check = (node, text) => {
        if (
          typeof text === 'string' &&
          /(?:^|[\s:])!?truncate!?(?=\s|$)/.test(text) &&
          !reported.has(node)
        ) {
          reported.add(node);
          context.report({
            node,
            message:
              'Use TruncatedText from shared/views/truncated-text instead of the bare truncate utility, because clipped text needs its full accessible name and a Tooltip reachable on hover and keyboard focus. Multi-line line-clamp is left to views that pair it with their own expand control, because those already reveal the full text in place.',
          });
        }
      };
      const classes = (node, seen = new Set()) => {
        if (!node || seen.has(node)) return;
        seen.add(node);
        const text = stringValue(node);
        if (text !== undefined) {
          check(node, text);
          return;
        }
        if (node.type === 'Identifier') {
          classes(variableOf(context, node)?.defs[0]?.node?.init, seen);
        } else if (node.type === 'TemplateLiteral') {
          for (const part of node.quasis) check(part, part.value.raw);
          for (const expression of node.expressions) classes(expression, seen);
        } else if (node.type === 'ConditionalExpression') {
          classes(node.consequent, seen);
          classes(node.alternate, seen);
        } else if (node.type === 'LogicalExpression') {
          classes(node.left, seen);
          classes(node.right, seen);
        } else if (node.type === 'CallExpression') {
          for (const argument of node.arguments) classes(argument, seen);
        } else if (node.type === 'ArrayExpression') {
          for (const element of node.elements) classes(element, seen);
        } else if (node.type === 'ObjectExpression') {
          for (const property of node.properties) {
            if (property.type === 'Property') {
              check(property.key, property.key.name ?? property.key.value);
            } else if (property.type === 'SpreadElement')
              classes(property.argument, seen);
          }
        } else if (
          [
            'JSXExpressionContainer',
            'TSAsExpression',
            'TSSatisfiesExpression',
          ].includes(node.type)
        ) {
          classes(node.expression, seen);
        }
      };
      return {
        JSXAttribute(node) {
          if (node.name.name === 'className') classes(node.value);
        },
      };
    },
  },
  'development-imports': {
    create(context) {
      const path = webPath(context);
      const development = /(?:^|\/)development-[^/]+/;
      const routerEntry = /^apps\/mobile\/src\/app\//.test(path);
      if (
        !/^(?:apps|packages)\/[^/]+\/src\//.test(path) ||
        (!routerEntry &&
          (/\.(?:spec|test)\.[cm]?[jt]sx?$/.test(path) ||
            development.test(path)))
      )
        return {};
      const devFlag = (node) =>
        (node.type === 'Identifier' && node.name === '__DEV__') ||
        (node.type === 'MemberExpression' &&
          !node.computed &&
          node.property.name === 'DEV' &&
          node.object.type === 'MemberExpression' &&
          node.object.property.name === 'env' &&
          node.object.object.type === 'MetaProperty' &&
          node.object.object.meta.name === 'import');
      const positive = (node) =>
        devFlag(node) ||
        (node.type === 'LogicalExpression' &&
          node.operator === '&&' &&
          (positive(node.left) || positive(node.right)));
      const guarded = (node) => {
        for (
          let child = node, parent = node.parent;
          parent;
          child = parent, parent = parent.parent
        )
          if (
            ((parent.type === 'ConditionalExpression' ||
              parent.type === 'IfStatement') &&
              parent.consequent === child &&
              positive(parent.test)) ||
            (parent.type === 'LogicalExpression' &&
              parent.operator === '&&' &&
              parent.right === child &&
              positive(parent.left))
          )
            return true;
        return false;
      };
      const check = (node, source, dynamic = false) => {
        if (!development.test(source ?? '')) return;
        if (
          node.importKind === 'type' ||
          node.exportKind === 'type' ||
          (node.specifiers?.length > 0 &&
            node.specifiers.every(
              (item) =>
                item.importKind === 'type' || item.exportKind === 'type',
            )) ||
          (dynamic && guarded(node))
        )
          return;
        context.report({
          node,
          message:
            'Load development-* modules only with a dynamic import behind __DEV__ or import.meta.env.DEV, because anything a production entry (including every Expo Router app route) imports ships to every user, including development tools.',
        });
      };
      return {
        ImportDeclaration: (node) => check(node, sourceOf(node)),
        ExportNamedDeclaration: (node) => check(node, sourceOf(node)),
        ExportAllDeclaration: (node) => check(node, sourceOf(node)),
        ImportExpression: (node) => check(node, sourceOf(node), true),
        CallExpression(node) {
          if (
            node.callee.type === 'Identifier' &&
            node.callee.name === 'require'
          )
            check(node, node.arguments[0]?.value);
        },
      };
    },
  },
  'client-platform-through-ports': {
    create(context) {
      const path = webPath(context);
      if (!path.startsWith('packages/client/src/')) return {};
      const message =
        'The shared client receives platform capabilities through ports and uses native Effect services and Atom state; React bindings, browser globals, Expo and native UI stay in each app so incompatible React runtimes cannot mix.';
      const check = (node) => {
        const source = sourceOf(node);
        if (
          source !== undefined &&
          /^(?:react(?:-native|-dom)?|@effect\/atom-react|@tanstack\/react-query|expo(?:-[^/]+)?|@expo\/[^/]+)(?:\/|$)/.test(
            source,
          )
        )
          context.report({ node, message });
      };
      return {
        ImportDeclaration: check,
        ImportExpression: check,
        ExportNamedDeclaration: check,
        ExportAllDeclaration: check,
        'Program:exit'(program) {
          for (const node of globalUses(
            context,
            program,
            new Set([
              'window',
              'document',
              'navigator',
              'location',
              'history',
              'localStorage',
              'sessionStorage',
            ]),
          ))
            context.report({ node, message });
        },
      };
    },
  },
  'web-no-module-mutable-binding': {
    create(context) {
      if (!runtimeWeb(webPath(context))) return {};
      return {
        Program(program) {
          for (const statement of program.body) {
            const declaration =
              statement.type === 'ExportNamedDeclaration'
                ? statement.declaration
                : statement;
            if (
              declaration?.type === 'VariableDeclaration' &&
              declaration.kind !== 'const'
            )
              context.report({
                node: declaration,
                message:
                  'Put client state and counters in the feature store.ts, because module-level mutable bindings bypass subscribers.',
              });
          }
        },
      };
    },
  },
  'web-no-context': hookBan({
    names: new Set(['createContext', 'useContext']),
    modules: reactModules,
    allowed: never,
    message: (name) =>
      `\`${name}\` is not ours here: shared client state is the feature store.ts and server data is Query; a provider hides who owns the value, because a provider hides ownership of shared client state.`,
  }),
  'web-no-action-hooks': hookBan({
    names: new Set(['useOptimistic', 'useActionState', 'useFormStatus']),
    modules: reactModules,
    allowed: never,
    message: (name) =>
      `\`${name}\` is not ours here: writes are commands/ mutations, optimistic updates live in the command, and form state is TanStack Form, because writes and optimistic updates need one command owner.`,
  }),
  'react-no-effects-or-refs': hookBan({
    names: new Set(['useEffect', 'useLayoutEffect', 'useRef']),
    modules: reactModules,
    applies: (path) =>
      [
        'apps/web/src/',
        'apps/desktop/src/',
        'apps/mobile/src/',
        'packages/client/src/',
      ].some((prefix) => path.startsWith(prefix)),
    allowed: (path) => path.startsWith('apps/web/src/components/ui/'),
    message: (name) =>
      `\`${name}\` keeps React in step with something outside it, so that resource belongs in an atom with a finalizer or a ref callback with cleanup; compute derived values during render and handle events in their handler.`,
  }),
  'web-no-manual-memo': hookBan({
    names: new Set(['useMemo', 'useCallback']),
    modules: reactModules,
    allowed: never,
    message: (name) =>
      `\`${name}\` is not ours here: the React Compiler memoizes every component; hand memoization hides what it cannot compile, because hand memoization hides failures of the compiler used by the build.`,
  }),
  'web-store-owns-atoms': {
    create(context) {
      const path = webPath(context);
      if (!runtimeWeb(path)) return {};
      const part = webPart(path);
      const message =
        'Native Atom state has one feature owner: mutable AtomRef values and persisted atoms belong to store.ts; queries and commands own async atoms, because competing stores or view-created atoms split subscriptions and cancellation. Zustand is retired.';
      let atoms = { locals: new Map(), namespaces: new Set() };
      let methods = { locals: new Map(), namespaces: new Set() };
      return {
        Program(program) {
          atoms = importedFrom(
            program,
            (source) => source === 'effect/reactivity',
          );
          methods = importedFrom(
            program,
            (source) => source === 'effect/reactivity/Atom',
          );
        },
        CallExpression(node) {
          const callee = node.callee;
          if (
            part !== 'store' &&
            (calledImport(callee, methods) === 'kvs' ||
              (callee.type === 'MemberExpression' &&
                promiseContinuationName(callee) === 'kvs' &&
                calledImport(callee.object, atoms) === 'Atom'))
          )
            context.report({ node, message });
        },
        ImportDeclaration(node) {
          const source = sourceOf(node) ?? '';
          if (zustandModule.test(source)) {
            context.report({ node, message });
            return;
          }
          if (node.importKind === 'type') return;
          for (const binding of node.specifiers) {
            if (binding.importKind === 'type') continue;
            const imported = source.startsWith('effect/reactivity/')
              ? source.slice('effect/reactivity/'.length)
              : source === 'effect/reactivity' &&
                  binding.type === 'ImportSpecifier'
                ? importedName(binding)
                : source === 'effect/reactivity'
                  ? '*'
                  : undefined;
            if (
              (['AtomRef', '*'].includes(imported) && part !== 'store') ||
              (['Atom', '*'].includes(imported) &&
                ['view', 'route'].includes(part))
            )
              context.report({ node: binding, message });
          }
        },
      };
    },
  },
  'web-store-owns-storage': {
    create(context) {
      const path = webPath(context);
      if (!runtimeWeb(path) || ['store', 'adapter'].includes(webPart(path)))
        return {};
      return {
        'Program:exit'(program) {
          for (const node of globalUses(context, program, storageGlobals))
            context.report({
              node,
              message:
                'Web Storage belongs to a feature store or its platform adapter; the shared Effect store owns persistence policy, so views and commands cannot bypass failure recovery.',
            });
        },
      };
    },
  },

  'web-overlays-own-handles': {
    create(context) {
      const path = webPath(context);
      if (!runtimeWeb(path) || webPart(path) === 'overlays') return {};
      return {
        CallExpression(node) {
          const name =
            node.callee.type === 'Identifier'
              ? node.callee.name
              : methodName(node.callee);
          if (/^create\w*Controller$/.test(name ?? ''))
            context.report({
              node,
              message:
                'An overlay controller is created in the feature overlays.ts only, so every trigger and every command opens the same overlay.',
            });
        },
      };
    },
  },
  'web-ui-library-owner': {
    create(context) {
      const path = webPath(context);
      if (!path.startsWith('apps/web/') && !path.startsWith('apps/desktop/'))
        return {};
      const ui = path.startsWith('apps/web/src/components/ui/');
      const check = (node, source = sourceOf(node) ?? '') => {
        if (replacedUiModule.test(source))
          context.report({
            node,
            message: `${source} was replaced by UI SDK; compose the wrapper in components/ui instead, because two overlay libraries keep separate Escape, focus and layer stacks that fight each other.`,
          });
        else if (uiSdkModule.test(source) && !ui)
          context.report({
            node,
            message:
              'Import UI SDK only inside apps/web/src/components/ui and compose those wrappers, because one owner keeps the styling, slots and library workarounds in one place.',
          });
      };
      return {
        ImportDeclaration: check,
        ImportExpression: check,
        ExportAllDeclaration: check,
        ExportNamedDeclaration(node) {
          if (node.source) check(node);
        },
        TSImportType(node) {
          const argument =
            node.argument?.type === 'TSLiteralType'
              ? node.argument.literal
              : (node.argument ?? node.source);
          if (
            argument?.type === 'Literal' &&
            typeof argument.value === 'string'
          )
            check(node, argument.value);
        },
      };
    },
  },
  'render-library-owner': {
    create(context) {
      const path = webPath(context);
      const mobile = path.startsWith('apps/mobile/');
      if (
        !mobile &&
        !path.startsWith('apps/web/') &&
        !path.startsWith('apps/desktop/')
      )
        return {};
      const check = (node, source = sourceOf(node) ?? '') => {
        if (replacedRendererModule.test(source))
          context.report({
            node,
            message: mobile
              ? `${source} is a second renderer; mobile draws its own code, diff, tree and Markdown views and highlights with Shiki, because one renderer per job keeps highlighting, themes and selection consistent.`
              : `${source} is a second renderer; web and desktop render code and diffs with @pierre/diffs, file trees with @pierre/trees and Markdown with @tanstack/markdown, because one renderer per job keeps highlighting, themes, virtualization and selection consistent.`,
          });
        else if (mobile && pierreBrowserRenderer.test(source))
          context.report({
            node,
            message: `${source} renders into a browser page; draw the view with mobile's own components and import only Pierre's utilities or themes, because React Native has no browser page for Pierre's renderers.`,
          });
      };
      return {
        ImportDeclaration: check,
        ImportExpression: check,
        ExportAllDeclaration: check,
        ExportNamedDeclaration(node) {
          if (node.source) check(node);
        },
      };
    },
  },
  'web-api-owns-request': {
    create(context) {
      const path = webPath(context);
      const part = webPart(path);
      if (
        !runtimeWeb(path) ||
        (path.startsWith('packages/client/') &&
          (part === 'api' ||
            path.startsWith('packages/client/src/shared/api/')))
      )
        return {};
      const check = (node) => {
        const specifier = sourceOf(node);
        if (specifier === undefined) return;
        if (
          ((specifier === 'effect/http-api' ||
            specifier === 'effect/http-api/HttpApiClient') &&
            (node.type === 'ImportExpression' ||
              node.type === 'ExportAllDeclaration' ||
              specifier === 'effect/http-api/HttpApiClient' ||
              node.specifiers?.some(
                (binding) =>
                  binding.type === 'ImportNamespaceSpecifier' ||
                  binding.imported?.name === 'HttpApiClient' ||
                  binding.imported?.value === 'HttpApiClient' ||
                  (node.type === 'ExportNamedDeclaration' &&
                    binding.local?.name === 'HttpApiClient'),
              ))) ||
          (specifier.startsWith('.') &&
            /(?:^|\/)shared\/api\/effect-client(?:\.ts)?$/.test(
              posix.normalize(posix.join(posix.dirname(path), specifier)),
            ) &&
            (node.type === 'ImportExpression' ||
              node.type === 'ExportAllDeclaration' ||
              node.specifiers?.some(
                (binding) =>
                  binding.type === 'ImportNamespaceSpecifier' ||
                  binding.imported?.name === 'transportLayer',
              )))
        )
          context.report({
            node,
            message:
              'Only the shared feature api.ts constructs the typed HTTP client; queries and commands use that API, because codec and transport policy must have one owner for every app.',
          });
      };
      return {
        ImportDeclaration: check,
        ImportExpression: check,
        ExportNamedDeclaration: check,
        ExportAllDeclaration: check,
      };
    },
  },
  'web-transport-owner': {
    create(context) {
      const path = webPath(context);
      if (!runtimeWeb(path)) return {};
      const inside = path.replace(
        /^(?:apps\/(?:web|mobile)|packages\/client)\/src\//,
        '',
      );
      const globalCallee = (callee, names) =>
        (callee.type === 'Identifier' && names.has(callee.name)) ||
        (callee.type === 'MemberExpression' &&
          !callee.computed &&
          callee.object.type === 'Identifier' &&
          globalObjects.has(callee.object.name) &&
          callee.property.type === 'Identifier' &&
          names.has(callee.property.name));
      return {
        CallExpression(node) {
          if (
            globalCallee(node.callee, new Set(['fetch'])) &&
            !inside.startsWith('shared/api/')
          )
            context.report({
              node,
              message:
                'Network requests belong in shared/api; a feature reaches them through its api.ts, because connection setup and errors need one transport owner.',
            });
        },
        NewExpression(node) {
          if (
            globalCallee(node.callee, new Set(['WebSocket', 'EventSource'])) &&
            !/^apps\/(?:web|mobile)\/src\/shared\/adapters\/live-socket\.ts$/.test(
              path,
            )
          )
            context.report({
              node,
              message:
                'Construct sockets only in the app shared/adapters/live-socket.ts and supply them to packages/client/live, because the shared Effect lifecycle owns reconnects, cancellation and protocol handling for every client.',
            });
        },
      };
    },
  },
  'web-timers-in-commands-and-store': {
    create(context) {
      const path = webPath(context);
      const part = webPart(path);
      if (!runtimeWeb(path) || part === 'command' || part === 'store')
        return {};
      return {
        'Program:exit'(program) {
          for (const node of globalUses(context, program, timerGlobals))
            context.report({
              node,
              message:
                'A timer lives in features/<domain>/commands/ or the feature store.ts, where the work it delays is owned; a view never schedules, because the owner of delayed work must also own its cancellation.',
            });
        },
      };
    },
  },
  'web-rules-are-pure': {
    create(context) {
      const path = webPath(context);
      if (webPart(path) !== 'web-rule') return {};
      const message =
        'features/<domain>/rules/ holds pure functions: no React, no I/O, only sibling rules, limits, contracts, shared client rules and native Schema/Redacted, because a decision must not depend on browser state or perform effects.';
      const check = (node) => {
        const specifier = sourceOf(node);
        if (specifier === undefined) return;
        const target = localTarget(path, specifier);
        const sibling =
          specifier.startsWith('./') && !specifier.slice(2).includes('/');
        if (
          target === 'config/limits' ||
          (specifier.startsWith('.') &&
            classify(
              posix.normalize(posix.join(posix.dirname(path), specifier)),
            )?.role === 'web-limits') ||
          sibling ||
          (target === undefined && pureRuleModules.test(specifier))
        )
          return;
        context.report({ node, message });
      };
      return {
        ImportDeclaration: check,
        ImportExpression: check,
        ExportNamedDeclaration: check,
        ExportAllDeclaration: check,
        'Program:exit'(program) {
          for (const node of globalUses(context, program, ioGlobals))
            context.report({ node, message });
        },
      };
    },
  },
  'web-views-no-await': viewRule((context) => ({
    AwaitExpression(node) {
      context.report({
        node,
        message:
          'A view does not await: it calls a command hook and renders the command state; the async work lives in commands/, because commands must own completion state across view unmounts.',
      });
    },
    ForOfStatement(node) {
      if (node.await)
        context.report({
          node,
          message:
            'A view does not await: it calls a command hook and renders the command state; the async work lives in commands/, because commands must own completion state across view unmounts.',
        });
    },
  })),
  'web-views-no-promise-chains': {
    create(context) {
      const path = webPath(context);
      if (!viewLike(path) && webPart(path) !== 'mobile-ui') return {};
      return {
        CallExpression(node) {
          if (!promiseContinuations.has(promiseContinuationName(node.callee)))
            return;
          context.report({
            node,
            message:
              'Views and mobile primitives do not sequence promise completion: use async work owned by a command or renderer, because that owner must handle failure and cancellation across unmounts.',
          });
        },
      };
    },
  },
  'web-views-no-iife': viewRule((context) => ({
    CallExpression(node) {
      if (
        node.callee.type === 'ArrowFunctionExpression' ||
        node.callee.type === 'FunctionExpression'
      )
        context.report({
          node,
          message:
            'A view does not invoke a function in place: render a large branch as a named component and compute a value with a named helper or a const above the return, because an anonymous inline decision cannot be named, reused or read at a glance.',
        });
    },
  })),
  'web-views-no-try': viewRule((context) => ({
    TryStatement(node) {
      context.report({
        node,
        message:
          'A view does not catch: a failed command reports through its hook state and the route error view; recovery lives in commands/, because command failures must reach command state or the error view.',
      });
    },
  })),
  'web-views-no-direct-data': viewRule((context, path) => ({
    ImportDeclaration(node) {
      const specifier = sourceOf(node) ?? '';
      const target = localTarget(path, specifier);
      const direct =
        target === 'shared/query' ||
        target?.startsWith('shared/query/') === true;
      if (direct) {
        context.report({
          node,
          message:
            'A view reads data through the feature hooks in queries/, commands/ and store.ts, not through the query client directly, because feature hooks own query and store subscriptions.',
        });
        return;
      }
      if (specifier !== '@tanstack/react-router') return;
      for (const specifierNode of node.specifiers)
        if (
          specifierNode.type === 'ImportSpecifier' &&
          routerDataHooks.has(
            specifierNode.imported.type === 'Identifier'
              ? specifierNode.imported.name
              : specifierNode.imported.value,
          )
        )
          context.report({
            node: specifierNode,
            message:
              'A view gets route data as props from its route, which reads loader data, params and search; the view stays reusable outside that route, because feature hooks own query and store subscriptions.',
          });
    },
  })),
  'web-views-no-transport': viewRule((context, path) => {
    const check = (node) => {
      const target = localTarget(path, sourceOf(node) ?? '');
      if (target === undefined) return;
      if (
        /^shared\/(?:api|live)(?:\/|$)/.test(target) ||
        /^features\/[^/]+\/api(?:\/|$)/.test(target)
      )
        context.report({
          node,
          message:
            'A view calls feature hooks from queries/ and commands/, never the transport, the live socket or the feature api.ts, because transport calls bypass command state and query lifecycle.',
        });
    };
    return {
      ImportDeclaration: check,
      ImportExpression: check,
      ExportNamedDeclaration: check,
      ExportAllDeclaration: check,
    };
  }),
  'web-views-no-contracts': viewRule((context) => ({
    ImportDeclaration(node) {
      if ((sourceOf(node) ?? '').startsWith('@porcelain/contracts'))
        context.report({
          node,
          message:
            'A view receives feature data; the contract is read and parsed in api.ts, queries/ and commands/, because transport shapes must be converted before reaching a view.',
        });
    },
  })),
  'web-dialogs-from-ui': pageRule((context) => ({
    JSXAttribute(node) {
      if (
        node.name.type === 'JSXIdentifier' &&
        node.name.name === 'role' &&
        dialogRoles.has(stringValue(node.value) ?? '')
      )
        context.report({
          node,
          message:
            'A dialog is Dialog, AlertDialog or Sheet from components/ui, which bring the role, the focus trap, Escape and the overlay; a page is a route. A hand-set dialog role copies them badly and fools the journeys that find it, because registry dialogs provide focus trapping, Escape and accessible roles.',
        });
    },
  })),
  'web-keys-through-hotkeys': pageRule((context) => ({
    CallExpression(node) {
      const callee = node.callee;
      if (
        callee.type !== 'MemberExpression' ||
        methodName(callee) !== 'addEventListener' ||
        callee.object.type !== 'Identifier' ||
        !keyTargets.has(callee.object.name) ||
        !keyEvents.has(stringValue(node.arguments[0]) ?? '')
      )
        return;
      context.report({
        node,
        message:
          'A keyboard shortcut is useHotkey from @tanstack/react-hotkeys with its keys in shared/workspace/shortcuts.ts, which scopes it and lists it in the shortcuts dialog; a window or document key listener fights every other shortcut and the editor. A key that belongs to one element is its onKeyDown, because global key listeners fight other shortcuts and the editor.',
      });
    },
  })),
  'web-navigation-through-router': pageRule((context) => ({
    'Program:exit'(program) {
      for (const node of globalUses(context, program, historyGlobals))
        context.report({
          node,
          message:
            "Navigation goes through TanStack Router: Link, useNavigate, useCanGoBack and useRouter().history.back(); window.history moves the page behind the router's back, so its location, loaders and blockers go stale.",
        });
    },
  })),
  'web-no-empty-catch': {
    create(context) {
      if (!inWeb(webPath(context))) return {};
      return {
        CatchClause(node) {
          if (node.body.body.length === 0)
            context.report({
              node,
              message:
                'An empty catch swallows the failure; let it reach the command state or the error view, or handle it by name, because swallowing errors hides failed commands from the user.',
            });
        },
      };
    },
  },
  'web-design-tokens': {
    create(context) {
      const path = webPath(context);
      if (
        (!path.startsWith(webSource) && !path.startsWith('apps/mobile/src/')) ||
        ['ui', 'mobile-ui'].includes(webPart(path))
      )
        return {};
      const message =
        'Use a design token (type scale, spacing, breakpoint or container size) instead of a hand-set px or rem length; web and mobile primitives in components/ui own their drawing, because one-off lengths drift from the design and from each other.';
      const handSet = /-\[-?\d*\.?\d+(?:px|rem)\]/;
      const check = (node, text) => {
        if (typeof text === 'string' && handSet.test(text))
          context.report({ node, message });
      };
      const length =
        /^(?:(?:min|max)?(?:Width|Height)|width|height|(?:margin|padding)(?:Top|Right|Bottom|Left|Start|End|Horizontal|Vertical)?|border.*(?:Width|Radius)|(?:row|column)?[Gg]ap|top|right|bottom|left|start|end|inset.*|flexBasis|fontSize|lineHeight|letterSpacing|textIndent|translate[XY]|perspective|shadowRadius)$/;
      const numeric = (node, seen = new Set()) => {
        if (!node || seen.has(node)) return false;
        seen.add(node);
        if (node.type === 'Literal') return typeof node.value === 'number';
        if (node.type === 'UnaryExpression')
          return (
            ['-', '+'].includes(node.operator) && numeric(node.argument, seen)
          );
        if (node.type === 'BinaryExpression')
          return (
            ['+', '-', '*', '/', '%', '**'].includes(node.operator) &&
            numeric(node.left, seen) &&
            numeric(node.right, seen)
          );
        if (node.type === 'Identifier')
          return numeric(variableOf(context, node)?.defs[0]?.node?.init, seen);
        return (
          ['TSAsExpression', 'TSSatisfiesExpression'].includes(node.type) &&
          numeric(node.expression, seen)
        );
      };
      const style = (node) => {
        for (const object of styleObjects(context, node))
          for (const property of object.properties) {
            if (
              property.type === 'Property' &&
              length.test(property.key.name ?? property.key.value ?? '') &&
              numeric(property.value)
            )
              context.report({ node: property, message });
          }
      };
      return {
        JSXAttribute(node) {
          if (
            path.startsWith('apps/mobile/src/') &&
            /^(?:style|[a-zA-Z]+Style)$/.test(
              node.name.type === 'JSXIdentifier' ? node.name.name : '',
            ) &&
            node.value?.type === 'JSXExpressionContainer'
          )
            style(node.value.expression);
        },
        Literal(node) {
          check(node, node.value);
        },
        TemplateElement(node) {
          check(node, node.value.raw);
        },
      };
    },
  },
  'web-no-loading-placeholders': {
    create(context) {
      if (!inApp(context)) return {};
      const check = (node, text) => {
        if (
          typeof text === 'string' &&
          /(?:^|[\s:'"`])animate-pulse\b/.test(text)
        )
          context.report({
            node,
            message:
              'Leave the space quiet while it loads, or show one small delayed spinner on a page the person opened, instead of a pulsing skeleton or placeholder, because a pulsing placeholder draws the eye to nothing while the real content loads.',
          });
      };
      return {
        Literal(node) {
          check(node, node.value);
        },
        TemplateElement(node) {
          check(node, node.value.raw);
        },
      };
    },
  },
  'web-readable-times': {
    create(context) {
      if (
        !inApp(context) &&
        !webPath(context).startsWith('packages/client/src/')
      )
        return {};
      return {
        CallExpression(node) {
          const callee = node.callee;
          if (
            callee.type !== 'MemberExpression' ||
            callee.property.type !== 'Identifier' ||
            !/^toLocale(?:Date|Time)?String$/.test(callee.property.name) ||
            callee.object.type !== 'NewExpression' ||
            callee.object.callee.type !== 'Identifier' ||
            callee.object.callee.name !== 'Date' ||
            node.arguments.length > 1
          )
            return;
          context.report({
            node,
            message:
              'Show a time with absoluteTime or clockTime from @porcelain/client/history/rules (or relativeTime), because a bare toLocaleString prints seconds and a different shape on every screen.',
          });
        },
      };
    },
  },
  'web-selection-keeps-weight': {
    create(context) {
      if (!inApp(context)) return {};
      const message =
        'Selecting, pressing or opening an item keeps its font weight; show the state with the background, the text colour or a border that is always there, because a bolder label grows wider and moves everything beside it.';
      const weight =
        /(?:^|\s)font-(?:thin|extralight|light|normal|medium|semibold|bold|extrabold|black)(?=\s|$)/;
      const stateWeight =
        /(?:^|\s)(?:[^\s:]+:)*(?:aria-|data-|group-|peer-|has-|hover|focus|active|checked|selected|open|current)[^\s:]*:(?:[^\s:]+:)*font-(?:thin|extralight|light|normal|medium|semibold|bold|extrabold|black)(?=\s|$)/;
      const stateName =
        /^(?:is)?(?:selected|active|current|pressed|checked|chosen|highlighted|open|value)$/i;
      const names = (node, found = []) => {
        if (!node || typeof node !== 'object') return found;
        if (node.type === 'Identifier') found.push(node.name);
        if (node.type === 'MemberExpression') {
          if (!node.computed && node.property.type === 'Identifier')
            found.push(node.property.name);
          names(node.object, found);
          return found;
        }
        for (const key of ['left', 'right', 'argument', 'expression'])
          names(node[key], found);
        return found;
      };
      const weighs = (node) => {
        const text = stringValue(node);
        return typeof text === 'string' && weight.test(text);
      };
      const bySelection = (test) =>
        names(test).some((name) => stateName.test(name));
      const check = (node, text) => {
        if (typeof text === 'string' && stateWeight.test(text))
          context.report({ node, message });
      };
      return {
        Literal(node) {
          check(node, node.value);
        },
        TemplateElement(node) {
          check(node, node.value.raw);
        },
        LogicalExpression(node) {
          if (
            node.operator === '&&' &&
            weighs(node.right) &&
            bySelection(node.left)
          )
            context.report({ node, message });
        },
        ConditionalExpression(node) {
          if (
            (weighs(node.consequent) || weighs(node.alternate)) &&
            bySelection(node.test)
          )
            context.report({ node, message });
        },
        Property(node) {
          const key = stringValue(node.key);
          if (
            typeof key === 'string' &&
            weight.test(key) &&
            bySelection(node.value)
          )
            context.report({ node, message });
        },
        JSXAttribute(node) {
          const value = node.value;
          if (
            node.name.type === 'JSXIdentifier' &&
            ['weight', 'fontWeight'].includes(node.name.name) &&
            value?.type === 'JSXExpressionContainer' &&
            ['ConditionalExpression', 'LogicalExpression'].includes(
              value.expression.type,
            ) &&
            bySelection(value.expression.test ?? value.expression.left)
          )
            context.report({ node, message });
        },
      };
    },
  },
  'web-motion-tokens': {
    create(context) {
      const path = webPath(context);
      const mobile = path.startsWith('apps/mobile/src/');
      if (
        (!path.startsWith(webSource) && !mobile) ||
        path === 'apps/mobile/src/components/ui/motion.ts'
      )
        return {};
      const motion =
        'Animate with the motion tokens: duration-fast, duration-base, duration-slow or duration-slower with ease-out or ease-in-out on the web (packages/theme/src/tokens.css), and duration and pendingDelay from components/ui/motion on the phone, because hand-set timings and curves give every screen its own feel.';
      const radius =
        'Round corners with the radius scale (rounded-xs to rounded-4xl, rounded-paper or rounded-full); a nested corner takes the step that matches its parent minus the padding between them, because hand-set radii break concentric corners.';
      const rawMotion = [
        /(?<![\w-])duration-(?:\d|\[)/,
        /(?<![\w-])ease-(?:linear|in(?!-out)|\[)/,
        /\[[^\]\s]*\d(?:ms|s)(?![\w-])/,
        /cubic-bezier\(/,
      ];
      const rawRadius = /(?<![\w-])rounded(?:-[a-z]{1,2})?-\[(?!inherit\])/;
      const check = (node, text) => {
        if (typeof text !== 'string') return;
        if (rawMotion.some((pattern) => pattern.test(text)))
          context.report({ node, message: motion });
        if (rawRadius.test(text)) context.report({ node, message: radius });
      };
      const timing =
        /^(?:animation|transition)(?:Duration|Delay|TimingFunction)$/;
      const shorthand = /^(?:animation|transition)$/;
      const timed = /\d(?:ms|s)\b|cubic-bezier\(/;
      const springing = new Set([
        'duration',
        'dampingRatio',
        'damping',
        'stiffness',
        'mass',
      ]);
      const literal = (node) =>
        node?.type === 'Literal' ||
        (node?.type === 'TemplateLiteral' && node.expressions.length === 0);
      const handSet = (node, seen = new Set()) => {
        if (!node || seen.has(node)) return false;
        seen.add(node);
        if (literal(node)) return true;
        if (node.type === 'Identifier')
          return handSet(variableOf(context, node)?.defs[0]?.node?.init, seen);
        if (['TSAsExpression', 'TSSatisfiesExpression'].includes(node.type))
          return handSet(node.expression, seen);
        return (
          node.type === 'BinaryExpression' &&
          handSet(node.left, seen) &&
          handSet(node.right, seen)
        );
      };
      const objectOf = (node, seen = new Set()) => {
        if (!node || seen.has(node)) return undefined;
        seen.add(node);
        if (node.type === 'ObjectExpression') return node;
        if (node.type === 'Identifier')
          return objectOf(variableOf(context, node)?.defs[0]?.node?.init, seen);
        if (['TSAsExpression', 'TSSatisfiesExpression'].includes(node.type))
          return objectOf(node.expression, seen);
        return undefined;
      };
      const numeric = (node, seen = new Set()) => {
        if (!node || seen.has(node)) return false;
        seen.add(node);
        if (node.type === 'Literal') return typeof node.value === 'number';
        if (node.type === 'Identifier')
          return numeric(variableOf(context, node)?.defs[0]?.node?.init, seen);
        return (
          node.type === 'BinaryExpression' &&
          numeric(node.left, seen) &&
          numeric(node.right, seen)
        );
      };
      const keyOf = (property) =>
        property.type === 'Property'
          ? (property.key.name ?? property.key.value ?? '')
          : '';
      return {
        Literal(node) {
          check(node, node.value);
        },
        TemplateElement(node) {
          check(node, node.value.raw);
        },
        JSXAttribute(node) {
          if (
            !/^(?:style|[a-zA-Z]+Style)$/.test(
              node.name.type === 'JSXIdentifier' ? node.name.name : '',
            ) ||
            node.value?.type !== 'JSXExpressionContainer'
          )
            return;
          for (const object of styleObjects(context, node.value.expression))
            for (const property of object.properties)
              if (
                (timing.test(keyOf(property)) && handSet(property.value)) ||
                (shorthand.test(keyOf(property)) &&
                  timed.test(stringValue(property.value) ?? ''))
              )
                context.report({ node: property, message: motion });
        },
        CallExpression(node) {
          if (!mobile) return;
          const callee = node.callee;
          const name =
            callee.type === 'Identifier' ? callee.name : methodName(callee);
          if (['withTiming', 'withSpring', 'withDecay'].includes(name)) {
            const config = objectOf(node.arguments[1]);
            for (const property of config?.properties ?? [])
              if (springing.has(keyOf(property)) && handSet(property.value))
                context.report({ node: property, message: motion });
          }
          if (
            (name === 'withDelay' && numeric(node.arguments[0])) ||
            (callee.type === 'MemberExpression' &&
              ['duration', 'delay'].includes(name) &&
              numeric(node.arguments[0]))
          )
            context.report({ node, message: motion });
        },
      };
    },
  },
  'web-interface-copy': {
    create(context) {
      const path = webPath(context);
      if (
        !path.startsWith(webSource) &&
        !path.startsWith('apps/mobile/src/') &&
        !path.startsWith('packages/client/src/')
      )
        return {};
      const messages = {
        dash: 'Interface copy has no em dash and no spaced hyphen or en dash used as a dash, because they read as machine-written; end the sentence or use a comma. A lone — for an empty value and an unspaced range such as 1–3 are fine.',
        words:
          'Interface copy uses plain words, because words like seamless, leverage, unlock or enhance read as machine-written and say nothing a person can check; use the plain word or say what the thing does.',
        generic:
          'A button or link names its result or destination, because Submit, OK, Go, Click here and Learn more make people read around them and a screen reader lists controls by name alone; write what happens, such as Save password or Open the pull request.',
        arrow:
          'A label ends without an arrow, because the words already say where it goes and a screen reader reads the glyph aloud; delete it. An arrow between two values, such as old → new, is fine.',
      };
      const dash = /—|[ \t\u00a0][-–][ \t\u00a0]/;
      const loneDash = /^\s*—\s*$/;
      const words =
        /\b(?:crucial|delv(?:e|es|ing)|enhanc(?:e|es|ed|ing|ement)|seamless(?:ly)?|showcas(?:e|es|ed|ing)|pivotal|vibrant|testament|elevat(?:e|es|ed|ing)|unlock(?:s|ed|ing)?|empower(?:s|ed|ing)?|leverag(?:e|es|ed|ing)|utiliz(?:e|es|ed|ing)|effortless(?:ly)?|streamlin(?:e|es|ed|ing)|supercharg(?:e|es|ed|ing)|revolutioniz(?:e|es|ed|ing)|game-changer|cutting-edge|paradigm|synergy)\b/i;
      const generic = new Set([
        'click here',
        'click',
        'learn more',
        'read more',
        'more info',
        'submit',
        'ok',
        'go',
      ]);
      const arrow = /(?:→|->|⟶|⇒)\s*$/;
      const labelAttributes = new Set([
        'aria-label',
        'title',
        'label',
        'placeholder',
        'accessibilityLabel',
      ]);
      const labelProperties = new Set([
        ...labelAttributes,
        'description',
        'message',
      ]);
      const named = (key) =>
        key?.type === 'Identifier' ? key.name : stringValue(key);
      const copyPosition = (node) => {
        if (node.type === 'JSXText') return true;
        let child = node;
        let parent = node.parent;
        while (
          parent &&
          (parent.type === 'TemplateLiteral' ||
            (parent.type === 'ConditionalExpression' &&
              parent.test !== child) ||
            parent.type === 'LogicalExpression')
        ) {
          child = parent;
          parent = parent.parent;
        }
        if (parent?.type === 'JSXAttribute')
          return (
            parent.name.type === 'JSXIdentifier' &&
            labelAttributes.has(parent.name.name)
          );
        if (parent?.type === 'JSXExpressionContainer')
          return (
            parent.parent?.type !== 'JSXAttribute' ||
            (parent.parent.name.type === 'JSXIdentifier' &&
              labelAttributes.has(parent.parent.name.name))
          );
        if (parent?.type === 'Property' && parent.value === child)
          return labelProperties.has(named(parent.key) ?? '');
        return false;
      };
      const check = (node, text) => {
        if (typeof text !== 'string') return;
        if (words.test(text)) {
          context.report({ node, message: messages.words });
          return;
        }
        if (!copyPosition(node)) return;
        const label = text
          .replace(/(?:→|->|›|»|\.{3}|…|[.!:])\s*$/u, '')
          .trim()
          .toLowerCase();
        if (
          dash.test(text) &&
          (node.type === 'TemplateElement' || !loneDash.test(text))
        )
          context.report({ node, message: messages.dash });
        else if (generic.has(label))
          context.report({ node, message: messages.generic });
        else if (arrow.test(text) && text.trim().length > 1)
          context.report({ node, message: messages.arrow });
      };
      return {
        JSXText(node) {
          check(node, node.value);
        },
        TemplateElement(node) {
          check(node, node.value.cooked ?? node.value.raw);
        },
        Literal(node) {
          if (
            node.parent?.type === 'ImportDeclaration' ||
            node.parent?.type === 'ExportNamedDeclaration' ||
            node.parent?.type === 'ExportAllDeclaration' ||
            (node.parent?.type === 'Property' && node.parent.key === node)
          )
            return;
          check(node, node.value);
        },
      };
    },
  },
  'web-no-eyebrows': {
    create(context) {
      if (!inApp(context)) return {};
      const check = (node, text) => {
        if (typeof text !== 'string') return;
        const tokens = text
          .split(/[\s"'`{}]+/)
          .map((token) => token.split(':').at(-1));
        if (
          tokens.includes('uppercase') &&
          tokens.some((token) =>
            /^tracking-(?:wide|wider|widest|\[(?!-)[^\]]+\])$/.test(
              token ?? '',
            ),
          )
        )
          context.report({
            node,
            message:
              'Product screens have no eyebrow labels, because small uppercase letter-spaced text above a heading repeats what the heading says and shouts over it; delete it, or make it the sentence-case heading.',
          });
      };
      return {
        Literal(node) {
          check(node, node.value);
        },
        TemplateElement(node) {
          check(node, node.value.raw);
        },
      };
    },
  },
  'web-no-side-accents': {
    create(context) {
      const path = webPath(context);
      if (
        !path.startsWith(webSource) ||
        path.startsWith(`${webSource}features/walkthroughs/`)
      )
        return {};
      const thick = /^border-[lrse]-(?:[2-9]|\d{2,}|\[)/;
      const coloured =
        /^border-[lrse]-(?!\d|\[|(?:border|input|control|transparent)\b)/;
      const line = /^border-[lrse]$/;
      const colour =
        /^border-(?:\(|\[|(?!(?:[xytblrse]|border|input|control|solid|dashed|dotted|double|none|collapse|separate|spacing)\b)[a-z])/;
      const inset = /^shadow-\[inset_-?[1-9]\d*px_0(?:px)?_/;
      const check = (node, text) => {
        if (typeof text !== 'string') return;
        const tokens = text
          .split(/[\s"'`{}]+/)
          .map((token) =>
            token.replace(/^.*:(?=!?-?[a-z])/, '').replace(/^!|!$/g, ''),
          );
        const bar =
          !path.startsWith(`${webSource}components/ui/`) &&
          tokens.includes('absolute') &&
          tokens.some((token) =>
            /^(?:left|right|start|end|inset-x)-0$/.test(token),
          ) &&
          tokens.some((token) => /^(?:inset-y|top|inset)-/.test(token)) &&
          tokens.some((token) => /^w-(?:0\.5|1|\[[1-4]px\])$/.test(token)) &&
          tokens.some((token) =>
            /^bg-(?!border\b|input\b|control\b|transparent\b)/.test(token),
          );
        const accent =
          bar ||
          tokens.some(
            (token) =>
              thick.test(token) || coloured.test(token) || inset.test(token),
          ) ||
          (tokens.some((token) => line.test(token)) &&
            tokens.some((token) => colour.test(token)));
        if (accent)
          context.report({
            node,
            message:
              'Mark a note, quote, card or selected row with a tinted background, a thin border on all sides or an icon that shows a real state, because a thick or coloured line on one side reads as a generated page. A plain border-l or border-r still divides panes, joins buttons and guides a tree.',
          });
      };
      return {
        Literal(node) {
          check(node, node.value);
        },
        TemplateElement(node) {
          check(node, node.value.raw);
        },
      };
    },
  },
  'web-shadcn-wrapper': {
    create(context) {
      if (!inWeb(webPath(context))) return {};
      return {
        JSXOpeningElement(node) {
          if (node.name.type !== 'JSXIdentifier') return;
          if (
            !nativePrimitives.has(node.name.name) &&
            !shadcnNames.has(node.name.name)
          )
            return;
          if (
            node.attributes.some(
              (attribute) =>
                attribute.type === 'JSXSpreadAttribute' &&
                attribute.argument.type === 'Identifier' &&
                attribute.argument.name === 'props',
            )
          )
            context.report({
              node,
              message:
                'Forwarding generic props through another primitive duplicates shadcn; use its registry component and variants in the feature view, because another generic primitive duplicates the registry component.',
            });
        },
      };
    },
  },
  'web-journey-imports': journeyRule((context, role) => {
    const message =
      role === 'e2e-spec'
        ? 'An e2e test imports test, expect and its fixtures from ./fixtures.ts, the shared kit from ../kit/ and @porcelain/contracts; the app and the server are reached only through the fixtures, which open the app the way a user does, because fixtures own isolation and pair the app as a user would.'
        : 'An integration test imports test, expect and its fixtures from ./fixtures.tsx, the shared kit from ../kit/, expect and describe from vite-plus/test, page and userEvent from vite-plus/test/browser, and @porcelain/contracts; the feature is rendered only through the fixtures, which pair and provide it the way the app does, because fixtures own isolation and pair the app as a user would.';
    const allowed = journeyImports[role];
    const check = (node) => {
      const source = sourceOf(node);
      if (source === undefined) {
        context.report({ node, message });
        return;
      }
      if (source.startsWith('@porcelain/contracts/')) return;
      if (allowed.local.test(source)) return;
      const names = allowed.packages.get(source);
      if (names === undefined || node.type !== 'ImportDeclaration') {
        context.report({ node, message });
        return;
      }
      for (const specifier of node.specifiers)
        if (
          specifier.type !== 'ImportSpecifier' ||
          !names.has(importedName(specifier))
        )
          context.report({ node: specifier, message });
    };
    return {
      ImportDeclaration: check,
      ImportExpression: check,
      ExportNamedDeclaration(node) {
        if (node.source) check(node);
      },
      ExportAllDeclaration: check,
    };
  }),
  'web-journey-asserts': journeyRule((context, role) => {
    const cases = [];
    const asserting = new Set();
    return {
      CallExpression(node) {
        const body = caseBody(node);
        if (body) cases.push({ node, body });
        if (retryingMatcher(node) || awaitedExpect(node, role))
          asserting.add(enclosingFunction(context, node));
      },
      'Program:exit'() {
        for (const { node, body } of cases)
          if (!asserting.has(body))
            context.report({
              node,
              message:
                'Every test case asserts in its own body what the user sees, with an awaited Playwright expect or Vitest expect.element, or what the server kept, with expect.poll; a case without one proves only that nothing threw, because a case without an assertion proves only that nothing threw.',
            });
      },
    };
  }),
  'web-journey-retrying-assertions': journeyRule((context, role) => ({
    CallExpression(node) {
      const message =
        role === 'e2e-spec'
          ? 'An e2e test asserts with an awaited web-first expect for what the page shows and expect.poll over the kit for what the server kept; a synchronous expect reads one moment and races the app, because a synchronous read races the app and server.'
          : 'An integration test asserts with retrying expect.element for what the page shows and expect.poll over the kit for what the server kept; a synchronous expect reads one moment and races the feature, and a bare expect only awaits .rejects or .resolves, because a synchronous read races the app and server.';
      if (node.callee.type === 'Identifier' && node.callee.name === 'expect') {
        if (!awaitedExpect(node, role)) context.report({ node, message });
        return;
      }
      const kind = expectCall(node);
      if (kind === undefined) return;
      if (!retryingAssertions.has(kind)) {
        context.report({ node, message });
        return;
      }
      const subject = node.arguments[0];
      if (
        kind === 'poll' &&
        !(
          subject &&
          (functionTypes.has(subject.type) || subject.type === 'Identifier')
        )
      )
        context.report({ node, message });
    },
  })),
  'web-journey-locators': journeyRule((context) => ({
    CallExpression(node) {
      const method = methodName(node.callee) ?? '';
      if (expectCall(node) === undefined && journeyLocatorReads.has(method)) {
        context.report({
          node,
          message:
            'A journey finds elements by role, label or text, the way a user and assistive technology do; CSS selectors, test ids and element reads couple it to markup and read one moment, because markup selectors couple user journeys to implementation details.',
        });
        return;
      }
      const named = journeyNamedLocators.get(method);
      if (named === undefined) return;
      const [first, second] = node.arguments;
      const name = named === 'options' ? objectProperty(second, 'name') : first;
      if (name === undefined || patternNode(name)) return;
      const exact = objectProperty(second, 'exact');
      if (exact?.type === 'Literal' && exact.value === true) return;
      context.report({
        node,
        message:
          'A journey names an element exactly: pass exact: true with a string name, or a RegExp that states its own bounds; a substring match finds another element whose label contains the text, and a product label is never renamed to dodge one, because markup selectors couple user journeys to implementation details.',
      });
    },
  })),
  'web-journey-no-waits': journeyRule((context) => {
    const message =
      'A journey never waits a fixed time; expect.element and expect.poll retry until the page or the server catches up and fail with what they last saw, because fixed delays race machines with different speeds.';
    return {
      CallExpression(node) {
        const name =
          node.callee.type === 'Identifier'
            ? node.callee.name
            : methodName(node.callee);
        if (journeyWaits.test(name ?? '')) context.report({ node, message });
      },
      'Program:exit'(program) {
        for (const node of globalUses(context, program, journeyTimers))
          context.report({ node, message });
      },
    };
  }),
  'web-journey-through-kit': journeyRule((context) => {
    const message =
      'A journey reaches the page through its locators and the server through the kit server and repo fixtures; the kit owns every /api path and the DOM, so a route or markup change is fixed in one place.';
    const report = (node) => context.report({ node, message });
    return {
      MetaProperty: report,
      Literal(node) {
        if (typeof node.value === 'string' && node.value.includes('/api/'))
          report(node);
      },
      TemplateElement(node) {
        if ((node.value.cooked ?? node.value.raw).includes('/api/'))
          report(node);
      },
      'Program:exit'(program) {
        for (const node of globalUses(context, program, journeyBypasses))
          report(node);
      },
    };
  }),
};

export function browserSpecNoMocks(context) {
  const role = journeyRole(context);
  if (role === undefined) return {};
  const message =
    'Browser behaviour runs against the real isolated server; vi mocks, spies, stubs and routed requests have no place in a browser case, and a race the test must reach goes through the kit fixtures that own it, because mocked transport cannot prove the real app and server agree.';
  return {
    AssignmentExpression(node) {
      if (replacesGlobal(node)) context.report({ node, message });
    },
    CallExpression(node) {
      if (replacesGlobal(node)) context.report({ node, message });
      if (
        role === 'e2e-spec' &&
        node.callee.type === 'MemberExpression' &&
        !node.callee.computed &&
        node.callee.property.type === 'Identifier' &&
        networkRoutes.has(node.callee.property.name)
      )
        context.report({ node, message });
    },
    ImportDeclaration(node) {
      if (sourceOf(node) !== 'vite-plus/test') return;
      for (const specifier of node.specifiers)
        if (
          specifier.type !== 'ImportSpecifier' ||
          ['vi', 'vitest'].includes(
            specifier.imported.type === 'Identifier'
              ? specifier.imported.name
              : specifier.imported.value,
          )
        )
          context.report({ node: specifier, message });
    },
    MemberExpression(node) {
      if (node.object.type === 'Identifier' && node.object.name === 'vi')
        context.report({ node, message });
    },
  };
}

export function browserSpecNoSkips(context) {
  const role = journeyRole(context);
  if (role === undefined) return {};
  const message =
    'Every test runs every time, once, and must pass at once; remove the skip, only, todo, fails, fixme, slow, fail, configure, setTimeout or the options object that sets retry, repeats or a timeout. Repetition is the runner option an investigation asks for, because retries and skips can hide an intermittent product failure.';
  return {
    MemberExpression(node) {
      if (
        testFunctions.has(rootName(node) ?? '') &&
        (node.computed ||
          (node.property.type === 'Identifier' &&
            (skipMembers.has(node.property.name) ||
              (role === 'e2e-spec' &&
                playwrightSkips.has(node.property.name)))))
      )
        context.report({ node, message });
    },
    CallExpression(node) {
      let callee = node.callee;
      while (callee.type === 'CallExpression') callee = callee.callee;
      const root = rootName(callee) ?? '';
      const hook = [
        'beforeAll',
        'beforeEach',
        'afterAll',
        'afterEach',
      ].includes(root);
      if (
        (testFunctions.has(root) || hook) &&
        (testOverrides(node, context, hook) ||
          node.arguments.some(
            (argument) => argument.type === 'ObjectExpression',
          ))
      )
        context.report({ node, message });
    },
  };
}
