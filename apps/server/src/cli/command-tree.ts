import { Context, Effect, Option, Ref, Schema } from 'effect';
import { Argument, Command, Flag, GlobalFlag } from 'effect/cli';
import {
  absolutePathSchema,
  listenHostSchema,
  listenPortSchema,
  DEFAULT_LISTEN_PORT,
} from '../config/server-settings.ts';
import { EnvironmentSettings } from '../config/environment-settings.ts';
import { CliOperations } from './operations.ts';
import {
  dataDirectoryFor,
  serverSettingsFor,
  type ShareAction,
  type WalkthroughAction,
} from './settings.ts';

export class CliExit extends Context.Service<CliExit, Ref.Ref<number>>()(
  '@porcelain/server/CliExit',
) {}

const dataDirectory = Flag.String('data-directory').pipe(
  Flag.withSchema(absolutePathSchema),
  Flag.withDescription(
    'Persistent state directory (defaults to PORCELAIN_DATA_DIRECTORY or ~/.porcelain)',
  ),
  Flag.optional,
);
const port = Flag.Int('port').pipe(
  Flag.withSchema(listenPortSchema),
  Flag.optional,
);
const serveFlags = {
  host: Flag.String('host').pipe(
    Flag.withSchema(listenHostSchema),
    Flag.optional,
  ),
  port,
  allowHosts: Flag.String('allow-host').pipe(
    Flag.withSchema(listenHostSchema),
    Flag.atLeast(0),
  ),
  lan: Flag.Boolean('lan').pipe(Flag.withDefault(false)),
};
const originSchema = Schema.String.check(
  Schema.makeFilter(
    (value) => {
      try {
        const url = new URL(value);
        return (
          (url.protocol === 'http:' || url.protocol === 'https:') &&
          url.pathname === '/' &&
          url.search === '' &&
          url.hash === '' &&
          url.username === '' &&
          url.password === ''
        );
      } catch {
        return false;
      }
    },
    {
      message:
        'Address must be an HTTP(S) origin such as http://192.168.1.5:3000',
    },
  ),
);

const rootConfiguration = Command.make('porcelain', serveFlags).pipe(
  Command.withSharedFlags({ dataDirectory }),
);
const directory = Effect.map(rootConfiguration, (input) => input.dataDirectory);

const finish = Effect.fn('Cli.exitCode')(function* (code: number) {
  const exit = yield* CliExit;
  yield* Ref.set(exit, code);
});

const serveHandler = Effect.fn('Cli.serveCommand')(function* (
  input: Parameters<typeof serverSettingsFor>[0],
) {
  const operations = yield* CliOperations;
  yield* operations.serve(yield* serverSettingsFor(input));
});

const serve = Command.make(
  'serve',
  serveFlags,
  Effect.fn('Cli.explicitServe')(function* (input) {
    const parent = yield* rootConfiguration;
    yield* serveHandler({ ...input, dataDirectory: parent.dataDirectory });
  }),
).pipe(Command.withDescription('Serve the web app and the Porcelain server'));
const status = Command.make(
  'status',
  {},
  Effect.fn('Cli.statusCommand')(function* () {
    const operations = yield* CliOperations;
    yield* finish(
      yield* operations.status({
        dataDirectory: yield* dataDirectoryFor(yield* directory),
      }),
    );
  }),
).pipe(
  Command.withDescription('Report whether a server owns the data directory'),
);
const devices = Command.make(
  'devices',
  {},
  Effect.fn('Cli.devicesCommand')(function* () {
    const operations = yield* CliOperations;
    yield* operations.devices({
      dataDirectory: yield* dataDirectoryFor(yield* directory),
    });
  }),
).pipe(
  Command.withDescription('List pending pairing links and paired devices'),
);
const pair = Command.make(
  'pair',
  {
    labels: Argument.String('name').pipe(Argument.atLeast(1)),
    addresses: Flag.String('address').pipe(
      Flag.withSchema(originSchema),
      Flag.atLeast(1),
    ),
    trusted: Flag.Boolean('trusted').pipe(Flag.withDefault(false)),
  },
  Effect.fn('Cli.pairCommand')(function* (input) {
    const operations = yield* CliOperations;
    yield* operations.pair({
      dataDirectory: yield* dataDirectoryFor(yield* directory),
      labels: input.labels,
      addresses: input.addresses.map((address) => new URL(address).origin),
      trusted: input.trusted,
    });
  }),
).pipe(
  Command.withDescription('Print one single-use pairing link per device name'),
);
const revoke = Command.make(
  'revoke',
  {
    id: Argument.String('id').pipe(Argument.withSchema(Schema.NonEmptyString)),
  },
  Effect.fn('Cli.revokeCommand')(function* (input) {
    const operations = yield* CliOperations;
    yield* finish(
      yield* operations.revoke({
        dataDirectory: yield* dataDirectoryFor(yield* directory),
        id: input.id,
      }),
    );
  }),
).pipe(Command.withDescription('Revoke a pending link or a paired device'));
const trustCommand = (name: 'trust' | 'untrust', trusted: boolean) =>
  Command.make(
    name,
    {
      id: Argument.String('id').pipe(
        Argument.withSchema(Schema.NonEmptyString),
      ),
    },
    Effect.fn(`Cli.${name}Command`)(function* (input) {
      const operations = yield* CliOperations;
      yield* operations.trust({
        dataDirectory: yield* dataDirectoryFor(yield* directory),
        id: input.id,
        trusted,
      });
    }),
  ).pipe(
    Command.withDescription(
      trusted
        ? 'Allow a paired device to update Porcelain'
        : 'Stop a paired device from updating Porcelain',
    ),
  );
const shareHandler = Effect.fn('Cli.shareCommand')(function* (
  action: ShareAction,
) {
  const operations = yield* CliOperations;
  yield* finish(
    yield* operations.share({
      dataDirectory: yield* dataDirectoryFor(yield* directory),
      action,
    }),
  );
});
const share = Command.make('share', {}, () =>
  shareHandler({ kind: 'show' }),
).pipe(
  Command.withDescription('Show or manage how this server is shared'),
  Command.withSubcommands([
    Command.make('check', {}, () => shareHandler({ kind: 'check' })),
    Command.make(
      'lan',
      { mode: Argument.Literals('mode', ['on', 'off']) },
      ({ mode }) => shareHandler({ kind: 'lan', on: mode === 'on' }),
    ),
    Command.make(
      'tailscale',
      {
        hostname: Argument.String('hostname').pipe(
          Argument.withSchema(Schema.NonEmptyString),
        ),
      },
      ({ hostname }) =>
        shareHandler({
          kind: 'tailnet',
          hostname: hostname === 'off' ? undefined : hostname,
        }),
    ),
    Command.make(
      'cloudflare',
      {
        hostname: Argument.String('hostname').pipe(
          Argument.withSchema(Schema.NonEmptyString),
        ),
      },
      ({ hostname }) =>
        shareHandler({
          kind: 'cloudflare',
          hostname: hostname === 'off' ? undefined : hostname,
        }),
    ),
  ]),
);
const serviceHandler = Effect.fn('Cli.serviceCommand')(function* (input: {
  readonly action: 'install' | 'status' | 'update' | 'recover' | 'uninstall';
  readonly port: Option.Option<number>;
  readonly allowDowngrade: boolean;
}) {
  const operations = yield* CliOperations;
  const environment = yield* (yield* EnvironmentSettings).read;
  yield* operations.service({
    action: input.action,
    dataDirectory: yield* dataDirectoryFor(yield* directory),
    port: Option.getOrElse(
      input.port,
      () => environment.port ?? DEFAULT_LISTEN_PORT,
    ),
    allowDowngrade: input.allowDowngrade,
  });
});
const service = Command.make('service').pipe(
  Command.withDescription('Manage the user service'),
  Command.withSubcommands([
    Command.make('install', { port }, ({ port }) =>
      serviceHandler({
        action: 'install',
        port,
        allowDowngrade: false,
      }),
    ),
    Command.make(
      'update',
      {
        allowDowngrade: Flag.Boolean('allow-downgrade').pipe(
          Flag.withDefault(false),
        ),
      },
      ({ allowDowngrade }) =>
        serviceHandler({
          action: 'update',
          port: Option.none(),
          allowDowngrade,
        }),
    ),
    ...(['status', 'recover', 'uninstall'] as const).map((action) =>
      Command.make(action, {}, () =>
        serviceHandler({
          action,
          port: Option.none(),
          allowDowngrade: false,
        }),
      ),
    ),
  ]),
);

export class CliVersion extends Context.Service<CliVersion, string>()(
  '@porcelain/server/CliVersion',
) {}

const help = Command.make(
  'help',
  {},
  (): Effect.Effect<void, never, CliVersion> =>
    Effect.gen(function* () {
      const version = yield* CliVersion;
      yield* GlobalFlag.Help.run(true, {
        command: porcelainCommand,
        commandPath: ['porcelain'],
        version,
        builtIns: GlobalFlag.BuiltIns,
      });
    }),
);

const comments = Command.make(
  'comments',
  { json: Flag.Boolean('json').pipe(Flag.withDefault(false)) },
  Effect.fn('Cli.commentsCommand')(function* (input) {
    const operations = yield* CliOperations;
    yield* operations.comments({
      dataDirectory: yield* dataDirectoryFor(yield* directory),
      json: input.json,
    });
  }),
).pipe(
  Command.withDescription(
    'Print the open review comments for the worktree in this directory (Markdown, or JSON with --json)',
  ),
);

const walkthroughHandler = Effect.fn('Cli.walkthroughCommand')(function* (
  action: WalkthroughAction,
) {
  const operations = yield* CliOperations;
  yield* operations.walkthrough({
    dataDirectory: yield* dataDirectoryFor(yield* directory),
    action,
  });
});
const walkthrough = Command.make('walkthrough').pipe(
  Command.withDescription(
    'Add a page and claims about your work to the Walkthrough of this worktree',
  ),
  Command.withSubcommands([
    Command.make('guide', {}, () => walkthroughHandler({ kind: 'guide' })).pipe(
      Command.withDescription('Print how to write the page and the claims'),
    ),
    Command.make(
      'add',
      {
        page: Argument.String('page').pipe(
          Argument.withDescription('The HTML file to show'),
          Argument.optional,
        ),
        claims: Flag.String('claims').pipe(
          Flag.withDescription('The JSON file that explains each changed file'),
          Flag.optional,
        ),
        base: Flag.String('base').pipe(
          Flag.withDescription(
            'The branch this one is compared with, such as origin/main',
          ),
          Flag.optional,
        ),
      },
      (input) => walkthroughHandler({ kind: 'add', ...input }),
    ).pipe(
      Command.withDescription('Show a page, claims or both in the Walkthrough'),
    ),
    Command.make('remove', {}, () =>
      walkthroughHandler({ kind: 'remove' }),
    ).pipe(Command.withDescription('Take the page and the claims back')),
  ]),
);

const open = Command.make(
  'open',
  {
    target: Argument.String('target').pipe(
      Argument.withDescription(
        'A folder inside a project, or a GitHub pull request link (defaults to this folder)',
      ),
      Argument.withDefault('.'),
    ),
    printUrl: Flag.Boolean('print-url').pipe(
      Flag.withDescription('Print the link instead of opening it'),
      Flag.withDefault(false),
    ),
    desktop: Flag.Boolean('desktop').pipe(
      Flag.withDescription(
        'Use a porcelain://open link for the Mac app instead of the browser address',
      ),
      Flag.withDefault(false),
    ),
  },
  Effect.fn('Cli.openCommand')(function* (input) {
    const operations = yield* CliOperations;
    yield* finish(
      yield* operations.open({
        dataDirectory: yield* dataDirectoryFor(yield* directory),
        ...input,
      }),
    );
  }),
).pipe(
  Command.withDescription(
    'Open a worktree or a GitHub pull request in Porcelain',
  ),
);

const windowUnits = new Map([
  ['s', 1000],
  ['m', 60_000],
  ['h', 3_600_000],
  ['d', 86_400_000],
]);
const windowSchema = Schema.String.check(
  Schema.makeFilter((value) => /^[1-9]\d*[smhd]$/.test(value), {
    message: 'Window must be a number and a unit, such as 30m, 2h or 1d',
  }),
);
const trace = Command.make('trace').pipe(
  Command.withDescription('Inspect the server trace file'),
  Command.withSubcommands([
    Command.make(
      'summary',
      {
        since: Flag.String('since').pipe(
          Flag.withSchema(windowSchema),
          Flag.withDescription(
            'Only count records from this recent window, such as 30m or 2h',
          ),
          Flag.optional,
        ),
        limit: Flag.Int('limit').pipe(
          Flag.withSchema(Schema.Int.check(Schema.isGreaterThan(0))),
          Flag.withDescription('Rows to show in each table'),
          Flag.withDefault(25),
        ),
      },
      Effect.fn('Cli.traceSummaryCommand')(function* (input) {
        const operations = yield* CliOperations;
        yield* finish(
          yield* operations.traceSummary({
            dataDirectory: yield* dataDirectoryFor(yield* directory),
            windowMs: Option.getOrUndefined(
              Option.map(
                input.since,
                (since) =>
                  Number(since.slice(0, -1)) *
                  (windowUnits.get(since.slice(-1)) ?? 0),
              ),
            ),
            limit: input.limit,
          }),
        );
      }),
    ).pipe(
      Command.withDescription(
        'Summarize recent spans, event-loop stalls and warnings, even while the server is stopped',
      ),
    ),
  ]),
);

export const porcelainCommand = rootConfiguration.pipe(
  Command.withHandler(serveHandler),
  Command.withDescription(
    'Understand what your coding agents changed, from a browser, Mac or phone',
  ),
  Command.withSubcommands([
    serve,
    status,
    pair,
    devices,
    revoke,
    comments,
    walkthrough,
    open,
    trustCommand('trust', true),
    trustCommand('untrust', false),
    share,
    service,
    trace,
    help,
  ]),
);
