import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Project } from 'typescript/sync';
import {
  SyntaxKind,
  type MethodSignatureDeclaration,
  type Node,
  type SourceFile,
} from 'typescript/ast';
import {
  isArrayLiteralExpression,
  isArrowFunction,
  isCallExpression,
  isClassDeclaration,
  isConstructorDeclaration,
  isFunctionExpression,
  isIdentifier,
  isInterfaceDeclaration,
  isMethodDeclaration,
  isMethodSignatureDeclaration,
  isPropertyAccessExpression,
  isPropertyAssignment,
  isStringLiteral,
  isTypeAliasDeclaration,
  isVariableDeclaration,
} from 'typescript/ast/is';
import { domainPackages, type ArchRule } from './policy.ts';
import {
  descendants,
  readTypeScriptProjects,
  sourceLocation,
} from './typescript-project.ts';

export type TypeFinding = { rule: ArchRule; from: string; to: string };

const writingPort = /(?:Store|Writer|Runner)$/;

const readingMethod =
  /^(?:read|list|find|count|by|seen|latest|last|running|finished)(?:[A-Z]|$)/;
const serviceFile = /\/packages\/[^/]+\/src\/services\/.+-service\.ts$/;
const useCaseFile = /\/apps\/server\/src\/use-cases\/.+\.ts$/;
const workflowFile = /\/apps\/server\/src\/runtime\/.+-workflow\.ts$/;
const useCaseOrPortFile =
  /\/apps\/server\/src\/(?:use-cases\/.+|ports\/.+-use-case-port)\.ts$/;

const storePortFile =
  /\/(?:packages\/[^/]+|apps\/server)\/src\/ports\/[^/]+\.ts$/;
const repositoryTables = ['reviews', 'repository'];
const tableLanes: Readonly<
  Record<string, Readonly<Record<string, readonly string[]>>>
> = {
  GitActionReceiptStore: { any: ['receipts', 'repository'] },
  WalkthroughStore: {
    claim: ['walkthroughWriting'],
    saveAssets: ['walkthroughWriting'],
    save: ['walkthroughs', 'walkthroughWriting', 'walkthroughAnswers'],
    readOldestAnswering: ['walkthroughAnswers'],
    settleAnswer: ['walkthroughAnswers'],
    failAnswering: ['walkthroughAnswers'],
    any: [
      'walkthroughs',
      'walkthroughWriting',
      'walkthroughAnswers',
      'repository',
    ],
  },
  OverviewStore: { any: ['repository'] },
  ReviewedFileStore: { any: ['reviewedMarks'] },
  DraftCommentStore: { any: repositoryTables },
  FilePreferenceStore: { any: ['project'] },
  InventoryStore: { any: ['inventory'] },
  GitHubAccountStore: { any: ['project'] },
  WorktreePresenceStore: {
    save: ['inventory'],
    remove: ['repository', 'project'],
    any: ['inventory', 'repository', 'project'],
  },
  WorktreeCatalogStore: { save: ['inventory'] },
  DeviceStore: { any: ['access'] },
  PairingGrantStore: { any: ['access'] },
  EnvironmentLabelStore: { any: ['access'] },
  ReviewGitSettingsStore: { any: ['access'] },
  RemoteAccessStore: { any: ['remoteAccess'] },
  DeviceSightingStore: { any: ['access'] },
  LiveTicketStore: { any: ['access'] },
  RouteStateStore: { any: ['remoteAccess'] },
  TunnelConnectionStore: { any: ['remoteAccess'] },
  DeviceConnectionStore: { any: ['access'] },
};
const readsBeforeLane: Readonly<Record<string, string>> = {
  ReadQueuedGitActionService:
    'resolves the exact persisted accepted request and its worktree before its repository lane can be chosen; acceptedAt must match before it returns',
  CheckWorktreeService:
    'resolves the worktree from the catalog before its lane can be chosen; a stale entry is refreshed by the refresh use case under its own inventory lane',
  CheckRefreshedWorktreeService:
    'answers the worktree the refresh just recorded, before its lane can be chosen',
  CheckProjectService: 'resolves the project before the lane is keyed on it',
  FindProjectService: 'resolves the project before the lane is keyed on it',
  CheckRequestOriginService:
    'reads the remote-access snapshot for every request; queuing it in the remote-access lane would hold all requests while routes open',
  IdentifyRequestClientService:
    'reads the remote-access snapshot for every request; queuing it in the remote-access lane would hold all requests while routes open',
};

type Lane =
  | 'read'
  | 'write'
  | 'background'
  | 'finish'
  | 'unqueued'
  | 'none'
  | 'unknown';

function isSpecFile(file: SourceFile): boolean {
  return file.fileName.endsWith('.spec.ts');
}

function executeMethods(file: SourceFile) {
  return file.statements.filter(isClassDeclaration).flatMap((declaration) =>
    descendants(declaration).filter((node) => {
      if (isMethodDeclaration(node))
        return isIdentifier(node.name) && node.name.text === 'execute';
      return (
        isFunctionExpression(node) &&
        isCallExpression(node.parent) &&
        isPropertyAssignment(node.parent.parent) &&
        node.parent.parent.name.getText() === 'execute'
      );
    }),
  );
}

function ownerDeclaration(project: Project, value: Node): Node | undefined {
  let declaration: Node | undefined = project.checker
    .getTypeAtLocation(value)
    ?.getSymbol()
    ?.declarations[0]?.resolve(project);
  while (declaration) {
    if (isClassDeclaration(declaration) || isInterfaceDeclaration(declaration))
      return declaration;
    if (declaration.kind === SyntaxKind.SourceFile) return undefined;
    declaration = declaration.parent;
  }
  return undefined;
}

function ownerNamed(project: Project, value: Node, name: string): boolean {
  const owner = ownerDeclaration(project, value);
  return (
    owner !== undefined &&
    (isClassDeclaration(owner) || isInterfaceDeclaration(owner)) &&
    owner.name?.text === name
  );
}

function thisMember(node: Node): string | undefined {
  return isPropertyAccessExpression(node) &&
    node.expression.kind === SyntaxKind.ThisKeyword &&
    isIdentifier(node.name)
    ? node.name.text
    : undefined;
}

function writingPortMethod(
  project: Project,
  call: Node,
): MethodSignatureDeclaration | undefined {
  if (!isCallExpression(call) || !isPropertyAccessExpression(call.expression))
    return undefined;
  const declaration = project.checker
    .getSymbolAtLocation(call.expression.name)
    ?.declarations[0]?.resolve(project);
  if (!declaration || !isMethodSignatureDeclaration(declaration))
    return undefined;
  const port = declaration.parent;
  return isInterfaceDeclaration(port) && writingPort.test(port.name.text)
    ? declaration
    : undefined;
}

function methodName(method: MethodSignatureDeclaration): string {
  return isIdentifier(method.name) ? method.name.text : '';
}

function writes(project: Project, declaration: Node): boolean {
  return descendants(declaration).some((node) => {
    const method = writingPortMethod(project, node);
    return method !== undefined && !readingMethod.test(methodName(method));
  });
}

function worktreeAccess(project: Project, owner: Node): boolean {
  const declaration = ownerDeclaration(project, owner);
  return (
    declaration !== undefined &&
    declaration
      .getSourceFile()
      .fileName.endsWith('/apps/server/src/runtime/worktree-access.ts')
  );
}

function worktreeAccessLane(method: Node): string {
  if (!isIdentifier(method)) return 'unknown';
  if (method.text === 'gitAction') return 'receipts';
  if (method.text === 'checkRemote') return 'remoteChecks';
  if (['reviewedMarks', 'changeReviewedMarks'].includes(method.text))
    return 'reviewedMarks';
  return method.text === 'editFiles' ? 'checkoutFiles' : 'repository';
}

function laneOf(
  project: Project,
  call: Node,
  callback: Node,
): Lane | undefined {
  if (!isCallExpression(call) || !isPropertyAccessExpression(call.expression))
    return undefined;
  const method = call.expression.name;
  const owner = call.expression.expression;
  if (!isIdentifier(method)) return undefined;
  const [first, second, third] = call.arguments;
  if (worktreeAccess(project, owner)) {
    if (
      ['transaction', 'changeReviewedMarks'].includes(method.text) &&
      (second === callback || third === callback)
    )
      return 'write';
    if (['read', 'reviewedMarks'].includes(method.text) && second === callback)
      return 'read';
    if (
      ['write', 'editFiles', 'checkRemote', 'exclusive'].includes(
        method.text,
      ) &&
      second === callback
    )
      return 'write';
    if (method.text === 'gitAction' && third === callback) return 'write';
    if (method.text === 'background' && second === callback)
      return 'background';
    if (method.text === 'reviews' && third === callback)
      return second &&
        isStringLiteral(second) &&
        (second.text === 'read' || second.text === 'write')
        ? second.text
        : 'unknown';
    return undefined;
  }
  if (!ownerNamed(project, owner, 'Lanes') && thisMember(owner) !== 'lanes')
    return undefined;
  if (method.text === 'background')
    return second === callback ? 'background' : undefined;
  if (method.text === 'unqueued')
    return first === callback ? 'unqueued' : undefined;
  if (method.text === 'finish')
    return second === callback ? 'finish' : undefined;
  if (method.text === 'commit')
    return second === callback ? 'write' : undefined;
  if (method.text === 'transaction')
    return second === callback || third === callback ? 'write' : undefined;
  if (method.text === 'runConsistent')
    return third === callback ? 'read' : undefined;
  if (method.text !== 'run' || third !== callback) return undefined;
  if (second && isStringLiteral(second))
    return second.text === 'read' || second.text === 'write'
      ? second.text
      : 'unknown';
  return 'unknown';
}

function laneKeyOf(project: Project, node: Node | undefined): string {
  if (!node) return 'unknown';
  if (
    isCallExpression(node) &&
    isPropertyAccessExpression(node.expression) &&
    (ownerNamed(project, node.expression.expression, 'LaneKeys') ||
      thisMember(node.expression.expression) === 'laneKeys') &&
    isIdentifier(node.expression.name)
  )
    return node.expression.name.text;
  if (isIdentifier(node)) {
    const declaration = project.checker
      .getSymbolAtLocation(node)
      ?.declarations[0]?.resolve(project);
    return declaration && isVariableDeclaration(declaration)
      ? laneKeyOf(project, declaration.initializer)
      : 'unknown';
  }
  return 'unknown';
}

function laneKeysOf(
  project: Project,
  node: Node | undefined,
): readonly string[] {
  if (!node || !isArrayLiteralExpression(node))
    return [laneKeyOf(project, node)];
  const keys = node.elements.map((element) => laneKeyOf(project, element));
  return keys.length === 0 || keys.includes('unknown') ? ['unknown'] : keys;
}

function laneKeyArgument(call: Node): Node | undefined {
  if (!isCallExpression(call) || !isPropertyAccessExpression(call.expression))
    return undefined;
  const [first] = call.arguments;
  if (!isIdentifier(call.expression.name)) return undefined;
  return first;
}

type LaneSite = { lane: Lane; keys: readonly string[] };

function isFunctionNode(node: Node): boolean {
  return isArrowFunction(node) || isFunctionExpression(node);
}

function privateCallSites(method: Node, name: string): Node[] {
  const owner = method.parent;
  return descendants(owner).filter(
    (node) =>
      isPropertyAccessExpression(node) &&
      thisMember(node) === name &&
      !(isMethodDeclaration(node.parent) && node.parent.name === node.name),
  );
}

function laneSitesAround(
  project: Project,
  node: Node,
  seen: Set<Node>,
): LaneSite[] {
  const none: LaneSite[] = [{ lane: 'none', keys: ['none'] }];
  for (let current = node; ; current = current.parent) {
    const parent = current.parent;
    if (isFunctionNode(current) && isCallExpression(parent)) {
      const lane = laneOf(project, parent, current);
      if (lane)
        return [
          {
            lane,
            keys:
              isPropertyAccessExpression(parent.expression) &&
              worktreeAccess(project, parent.expression.expression)
                ? [worktreeAccessLane(parent.expression.name)]
                : lane === 'unqueued'
                  ? ['none']
                  : laneKeysOf(project, laneKeyArgument(parent)),
          },
        ];
      if (
        isPropertyAssignment(parent.parent) &&
        parent.parent.name.getText() === 'execute'
      )
        return none;
      if (
        !isCallExpression(parent.expression) ||
        !isPropertyAccessExpression(parent.expression.expression) ||
        parent.expression.expression.name.getText() !== 'fn'
      )
        continue;
      let binding: Node = parent;
      while (
        binding.parent.kind !== SyntaxKind.SourceFile &&
        !isClassDeclaration(binding.parent)
      ) {
        if (isVariableDeclaration(binding)) break;
        binding = binding.parent;
      }
      if (
        isVariableDeclaration(binding) &&
        isIdentifier(binding.name) &&
        !seen.has(binding)
      ) {
        seen.add(binding);
        const symbol = project.checker.getSymbolAtLocation(binding.name);
        let owner: Node = binding;
        while (
          !isClassDeclaration(owner) &&
          owner.kind !== SyntaxKind.SourceFile
        )
          owner = owner.parent;
        const sites = descendants(owner).filter(
          (candidate) =>
            isCallExpression(candidate) &&
            isIdentifier(candidate.expression) &&
            project.checker.getSymbolAtLocation(candidate.expression) ===
              symbol,
        );
        return sites.length
          ? sites.flatMap((site) => laneSitesAround(project, site, seen))
          : none;
      }
    }
    if (isMethodDeclaration(current)) {
      const name = isIdentifier(current.name) ? current.name.text : '';
      if (name === 'execute' || seen.has(current)) return none;
      seen.add(current);
      const sites = privateCallSites(current, name);
      return sites.length === 0
        ? none
        : sites.flatMap((site) => laneSitesAround(project, site, seen));
    }
    if (
      isConstructorDeclaration(current) ||
      current.kind === SyntaxKind.SourceFile
    )
      return none;
  }
}

function tableCalls(
  project: Project,
  declaration: Node,
): { store: string; method: string; allowed: readonly string[] }[] {
  return [declaration, ...descendants(declaration)].flatMap((node) => {
    if (!isCallExpression(node) || !isPropertyAccessExpression(node.expression))
      return [];
    const method = project.checker
      .getSymbolAtLocation(node.expression.name)
      ?.declarations[0]?.resolve(project);
    if (!method || !isMethodSignatureDeclaration(method)) return [];
    const port = method.parent;
    if (!isInterfaceDeclaration(port)) return [];
    const lanes = tableLanes[port.name.text];
    const name = methodName(method);
    const allowed = lanes?.[name] ?? lanes?.['any'];
    return allowed ? [{ store: port.name.text, method: name, allowed }] : [];
  });
}

function tableFindings(
  root: string,
  project: Project,
  call: Node,
  service: Node,
  field: string,
): TypeFinding[] {
  const serviceName =
    isClassDeclaration(service) && service.name ? service.name.text : '';
  const sites = laneSitesAround(project, call, new Set());
  return tableCalls(project, service).flatMap(({ store, method, allowed }) =>
    sites
      .filter(
        (site) =>
          !site.keys.some((key) => allowed.includes(key)) &&
          !(site.keys[0] === 'none' && serviceName in readsBeforeLane),
      )
      .map((site) => ({
        rule: 'lane-per-table',
        from: sourceLocation(root, call),
        to: `${field} calls ${store}.${method}; that table belongs to the ${allowed.join(' or ')} lane, so run it inside lanes.run(this.laneKeys.${allowed[0] ?? ''}(...)), not ${site.keys[0] === 'none' ? 'outside any lane' : `the ${site.keys.join(' or ')} lane`}`,
      })),
  );
}

function storeLaneFindings(root: string, file: SourceFile): TypeFinding[] {
  return file.statements.flatMap((node) => {
    if (
      !(isInterfaceDeclaration(node) || isTypeAliasDeclaration(node)) ||
      !node.name.text.endsWith('Store')
    )
      return [];
    if (Object.hasOwn(tableLanes, node.name.text)) return [];
    return [
      {
        rule: 'lane-per-table',
        from: sourceLocation(root, node),
        to: `${node.name.text} has no tableLanes entry; name the lane that owns its table so its calls cannot race writes`,
      },
    ];
  });
}

function laneFindings(
  root: string,
  project: Project,
  file: SourceFile,
  writerCache: Map<Node, boolean>,
): TypeFinding[] {
  const result: TypeFinding[] = [];
  for (const node of descendants(file)) {
    if (!isCallExpression(node) || !isPropertyAccessExpression(node.expression))
      continue;
    const target = node.expression.expression;
    if (!isIdentifier(node.expression.name)) continue;
    const direct = workflowFile.test(file.fileName)
      ? writingPortMethod(project, node)
      : undefined;
    const field = thisMember(target) ?? target.getText();
    let writer: boolean;
    if (direct && !readingMethod.test(methodName(direct))) {
      result.push(...tableFindings(root, project, node, node, field));
      writer = true;
    } else {
      if (node.expression.name.text !== 'execute') continue;
      const declaration = ownerDeclaration(project, target);
      if (!declaration || !isClassDeclaration(declaration)) continue;
      if (!serviceFile.test(declaration.getSourceFile().fileName)) continue;
      result.push(...tableFindings(root, project, node, declaration, field));
      writer = writerCache.get(declaration) ?? writes(project, declaration);
      writerCache.set(declaration, writer);
    }
    if (!writer) continue;
    const lanes = laneSitesAround(project, node, new Set()).map(
      (site) => site.lane,
    );
    const wrong = lanes.filter(
      (lane) => lane !== 'write' && lane !== 'background' && lane !== 'finish',
    );
    if (wrong.length > 0)
      result.push({
        rule: 'lane-mode-matches-service',
        from: sourceLocation(root, node),
        to: `${field} writes; call it inside a 'write' lane, lanes.background or the shutdown context lanes.finish, never in ${[...new Set(wrong)].join(' or ')} lane, because a read lane cannot serialize a service that writes`,
      });
  }
  return result;
}

function resolvesWorktree(project: Project, declaration: Node): boolean {
  return descendants(declaration).some((node) => {
    if (!isCallExpression(node) || !isPropertyAccessExpression(node.expression))
      return false;
    const { name, expression } = node.expression;
    if (!isIdentifier(name)) return false;
    if (
      [
        'read',
        'write',
        'editFiles',
        'gitAction',
        'checkRemote',
        'exclusive',
        'reviews',
        'reviewedMarks',
        'changeReviewedMarks',
        'transaction',
        'background',
      ].includes(name.text) &&
      worktreeAccess(project, expression)
    )
      return true;
    if (name.text !== 'execute') return false;
    if (
      thisMember(expression) === 'checkWorktree' ||
      ownerNamed(project, expression, 'CheckWorktreeService') ||
      ownerNamed(project, expression, 'CheckRefreshedWorktreeService')
    )
      return true;
    const target = ownerDeclaration(project, expression);
    return (
      target !== undefined &&
      useCaseOrPortFile.test(target.getSourceFile().fileName)
    );
  });
}

function worktreeCheckFindings(
  root: string,
  project: Project,
  file: SourceFile,
): TypeFinding[] {
  const { checker } = project;
  return file.statements.filter(isClassDeclaration).flatMap((declaration) => {
    const name = declaration.name?.text ?? '';
    const execute = executeMethods(file).find((method) =>
      descendants(declaration).includes(method),
    );
    const signature = execute && checker.getSignatureFromDeclaration(execute);
    const input = signature && checker.getParameterType(signature, 0);
    const scoped =
      input !== undefined &&
      checker
        .getPropertiesOfType(input)
        .some((property) => property.name === 'worktreeId');
    if (!execute || !scoped || resolvesWorktree(project, declaration))
      return [];
    return [
      {
        rule: 'worktree-use-case-checks',
        from: sourceLocation(root, execute),
        to: `${name} takes a worktreeId; resolve it with this.checkWorktree.execute before using it, or hand it to a use case that does, because the catalog must resolve the worktree before its files are accessed`,
      },
    ];
  });
}

const commandViewFile =
  /\/packages\/client\/src\/shared\/api\/command-view\.ts$/;

function atomRead(node: Node): Node | undefined {
  if (!isCallExpression(node)) return undefined;
  const callee = node.expression;
  if (
    isPropertyAccessExpression(callee) &&
    isIdentifier(callee.expression) &&
    callee.expression.text === 'Atom' &&
    isIdentifier(callee.name) &&
    callee.name.text === 'map'
  )
    return node.arguments[0];
  if (node.arguments.length !== 1) return undefined;
  const reader =
    (isIdentifier(callee) && callee.text === 'get') ||
    (isPropertyAccessExpression(callee) &&
      isIdentifier(callee.expression) &&
      callee.expression.text === 'get' &&
      isIdentifier(callee.name) &&
      ['get', 'once'].includes(callee.name.text));
  return reader ? node.arguments[0] : undefined;
}

function waitingOnly(read: Node): boolean {
  const parent = read.parent;
  return (
    isPropertyAccessExpression(parent) &&
    parent.expression === read &&
    isIdentifier(parent.name) &&
    parent.name.text === 'waiting'
  );
}

function commandReadFindings(
  root: string,
  project: Project,
  file: SourceFile,
): TypeFinding[] {
  return descendants(file).flatMap((node) => {
    const atom = atomRead(node);
    if (
      !atom ||
      waitingOnly(node) ||
      project.checker.getTypeAtLocation(atom)?.getSymbol()?.name !==
        'AtomResultFn'
    )
      return [];
    return [
      {
        rule: 'command-result-through-view',
        from: sourceLocation(root, node),
        to: "reads a command's result directly; build the view with commandView from shared/api/command-view.ts, because a result read elsewhere outlives the screen that ran the command and shows its old failure when that screen opens again",
      },
    ];
  });
}

export function typeRuleFindings(root: string): TypeFinding[] {
  const configs = [
    ...[...domainPackages, 'kernel'].map((name) =>
      join(root, 'packages', name, 'tsconfig.json'),
    ),
    join(root, 'apps/server/tsconfig.json'),
    ...[join(root, 'packages/client/tsconfig.json')].filter(existsSync),
  ];
  const checked = new Set<string>();
  const writerCache = new Map<Node, boolean>();
  return readTypeScriptProjects(root, configs, (project, config) => {
    const findings: TypeFinding[] = [];
    const inServer = config.endsWith('apps/server/tsconfig.json');
    const inClient = config.endsWith('packages/client/tsconfig.json');
    for (const name of project.program.getSourceFileNames()) {
      if (!name.startsWith(root) || name.includes('/node_modules/')) continue;
      if (!inServer && checked.has(name)) continue;
      const file = project.program.getSourceFile(name);
      if (!file || isSpecFile(file)) continue;
      if (inClient) {
        if (
          name.startsWith(join(root, 'packages/client/src/')) &&
          !commandViewFile.test(name)
        )
          findings.push(...commandReadFindings(root, project, file));
        continue;
      }
      if (storePortFile.test(name) && !checked.has(name))
        findings.push(...storeLaneFindings(root, file));
      if (inServer) {
        if (workflowFile.test(name))
          findings.push(...laneFindings(root, project, file, writerCache));
        if (useCaseFile.test(name))
          findings.push(
            ...laneFindings(root, project, file, writerCache),
            ...worktreeCheckFindings(root, project, file),
          );
        continue;
      }
      checked.add(name);
    }
    return findings;
  });
}
