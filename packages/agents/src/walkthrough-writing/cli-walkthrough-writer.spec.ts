import { temporaryRoot } from '@porcelain/kernel/test-kit/temporary-root';
import {
  mkdtemp,
  writeFile,
  readFile,
  readdir,
  rm,
  mkdir,
} from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { Effect, Layer, ManagedRuntime, Schema } from 'effect';
import { NodeServices } from '@effect/platform-node';
import { expect, it, onTestFinished } from 'vite-plus/test';
import {
  WalkthroughModelReader,
  WalkthroughWriter,
} from '@porcelain/walkthroughs/ports';
import type { WalkthroughJob } from '@porcelain/walkthroughs/models';
import { cliWalkthroughWriterLayer } from './cli-walkthrough-writer.ts';
const processGroup = { lingerMs: 20, cleanupMs: 1000, pollMs: 5 };
const run: WalkthroughJob['run'] = {
  id: 'run',
  projectId: 'project',
  worktreeId: 'worktree',
  pullRequestNumber: undefined,
  baseOid: 'a'.repeat(40),
  baseRef: 'refs/heads/main',
  contentTreeOid: 'a'.repeat(40),
  includesUncommitted: true,
  headOid: 'b'.repeat(40),
  writer: { provider: 'claude', model: 'claude-opus-5-5', effort: 'high' },
  sessionId: undefined,
  createdAt: '2026-11-09T00:00:00Z',
  state: { status: 'queued' },
};
const MCP_CONFIGURATION = String.raw`
function configuredWalkthroughMcp(override) {
  const url = /porcelain_walkthrough=\{enabled=true,url="([^"]+)"/.exec(override ?? '')?.[1];
  return url === undefined ? [] : [{
    name: 'porcelain_walkthrough',
    enabled: true,
    transport: {type: 'streamable_http', url, bearer_token_env_var: 'PORCELAIN_WALKTHROUGH_MCP_TOKEN'},
  }];
}
`;
async function fixture(
  script: string,
  onTestFinished: (callback: () => Promise<void>) => void,
  deadlineMs = 5000,
  idleMs?: number,
) {
  const folder = await mkdtemp(join(temporaryRoot, 'walkthrough-cli-'));
  const command = join(folder, 'writer');
  await writeFile(
    command,
    '#!/usr/bin/env node\n' + MCP_CONFIGURATION + script,
    { mode: 0o700 },
  );
  const runtime = ManagedRuntime.make(
    cliWalkthroughWriterLayer({
      processGroup,
      command,
      deadlineMs,
      answerDeadlineMs: deadlineMs,
      ...(idleMs === undefined ? {} : { idleMs }),
    }).pipe(
      Layer.provide(NodeServices.layer),
      Layer.provide(
        Layer.succeed(WalkthroughModelReader, {
          read: () =>
            Effect.succeed([
              {
                provider: 'claude',
                model: 'claude-opus-5-5',
                label: 'Opus',
                efforts: ['low', 'medium', 'high', 'xhigh', 'max'],
                defaultEffort: 'high',
              },
              {
                provider: 'codex',
                model: 'gpt-5.5',
                label: 'Codex',
                efforts: ['low', 'medium', 'high', 'xhigh'],
                defaultEffort: 'medium',
              },
            ]),
        }),
      ),
    ),
  );
  onTestFinished(async () => {
    await runtime.dispose();
    await rm(folder, { recursive: true, force: true });
  });
  const sessions: string[] = [];
  const activities: string[] = [];
  const result = (selectedWriter = run.writer) =>
    runtime.runPromise(
      Effect.gen(function* () {
        const writer = yield* WalkthroughWriter;
        return yield* writer
          .write({
            run: { ...run, writer: selectedWriter },
            worktreePath: folder,
            patch: 'diff --git a/notes.md b/notes.md\n+captured notes\n',
            files: [],
            transcript: [
              { speaker: 'developer', at: '', text: 'The human intent' },
            ],
            evidence: {
              title: 'Public change',
              body: '',
              checks: undefined,
              assets: [
                {
                  id: 'fixture-image',
                  mediaType: 'image/png',
                  bytes: new Uint8Array([137, 80, 78, 71]),
                  caption: 'Existing proof',
                },
              ],
            },
            recordSession: (id) =>
              Effect.sync(() => {
                sessions.push(id);
              }),
            reportActivity: (message) =>
              Effect.sync(() => {
                activities.push(message);
              }),
          })
          .pipe(Effect.result);
      }),
    );
  const answer = (
    overrides: Partial<{
      sessionId: string | undefined;
      writer: WalkthroughJob['run']['writer'];
    }> = {},
  ) =>
    runtime.runPromise(
      Effect.gen(function* () {
        const writer = yield* WalkthroughWriter;
        return yield* writer
          .answer({
            run: {
              ...run,
              writer: overrides.writer ?? run.writer,
              sessionId:
                'sessionId' in overrides
                  ? overrides.sessionId
                  : 'writer-session',
            },
            content: {
              version: 1,
              outcome: 'worth_knowing',
              title: 'A small change',
              summary: 'Before and after.',
              growth: [],
              stops: [],
              onlyInTranscript: [],
              stillUnclear: [],
            },
            worktreePath: folder,
            patch: 'diff --git a/notes.md b/notes.md\n+captured notes\n',
            stopTitle: 'Keep the retry local',
            text: 'Why is the retry here?',
          })
          .pipe(Effect.result);
      }),
    );
  return { folder, result, sessions, activities, answer };
}
it('drops invalid Claude block requests while keeping valid blocks in order', async ({
  onTestFinished,
}) => {
  const notes = { kind: 'files', files: [{ path: 'notes.md', note: 'Notes' }] };
  const glossary = {
    kind: 'files',
    files: [{ path: 'glossary.md', note: 'Terms' }],
  };
  const answer = {
    outcome: 'worth_knowing',
    title: 'Explain the notes',
    summary: 'Before and after.',
    growth: [],
    stops: [
      {
        title: 'Keep the guide together',
        explanation: 'The glossary explains the notes.',
        blocks: [
          notes,
          { kind: 'invented' },
          { kind: 'files', files: [{ path: 'missing-note.md' }] },
          glossary,
        ],
      },
    ],
    onlyInTranscript: [],
    stillUnclear: [],
  };
  const { result } = await fixture(
    `const resumed=process.argv.includes('--resume'); require('fs').readFileSync(0,'utf8'); console.log(JSON.stringify({type:'result',structured_output:resumed ? ${JSON.stringify(answer)} : {understood:'A guide',could_not_tell:[]}}));`,
    onTestFinished,
  );
  expect(await result()).toMatchObject({
    success: { content: { stops: [{ blocks: [notes, glossary] }] } },
  });
});

it('keeps Claude sessions across temporary homes without executing developer shell profiles', async ({
  onTestFinished,
}) => {
  const test = await fixture(
    `const fs = require('fs'); const cp = require('child_process'); const path = require('path'); const args = process.argv.slice(2); fs.readFileSync(0, 'utf8'); const home = process.env.HOME; const session = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(home, '.claude'), 'session'); const resuming = args.includes('--resume'); if (resuming && fs.readFileSync(session, 'utf8') !== 'saved session') process.exit(2); fs.writeFileSync(session, 'saved session'); for (const shell of process.platform === 'darwin' ? ['/bin/bash', '/bin/zsh'] : ['/bin/bash']) cp.execFileSync(shell, ['-lc', '[ ! -f "$HOME/.zshrc" ] || . "$HOME/.zshrc"']); console.log(JSON.stringify({type:'result',structured_output: resuming ? {outcome:'worth_knowing',title:'A small change',summary:'Done',growth:[],stops:[],onlyInTranscript:[],stillUnclear:[]} : {understood:'First',could_not_tell:[]}}));`,
    onTestFinished,
  );
  const home = join(test.folder, 'developer');
  await mkdir(join(home, '.claude'), { recursive: true });
  await mkdir(join(home, 'Library/Keychains'), { recursive: true });
  await writeFile(join(home, '.claude.json'), '{}');
  const marker = join(home, 'startup-ran');
  for (const profile of [
    '.bash_profile',
    '.profile',
    '.zshenv',
    '.zprofile',
    '.zshrc',
    '.zlogin',
  ])
    await writeFile(join(home, profile), `printf ran >> '${marker}'\n`);
  for (const shell of process.platform === 'darwin'
    ? ['/bin/bash', '/bin/zsh']
    : ['/bin/bash'])
    execFileSync(shell, ['-lc', 'true'], {
      env: { ...process.env, HOME: home, ZDOTDIR: home },
    });
  expect(await readFile(marker, 'utf8')).toContain('ran');
  await rm(marker);
  const previous = {
    HOME: process.env.HOME,
    SHELL: process.env.SHELL,
    CLAUDE_CONFIG_DIR: process.env.CLAUDE_CONFIG_DIR,
  };
  onTestFinished(() => {
    for (const [key, value] of Object.entries(previous))
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
  });
  process.env.HOME = home;
  process.env.SHELL = '/bin/bash';
  delete process.env.CLAUDE_CONFIG_DIR;
  const result = await test.result();
  expect(result._tag).toBe('Success');
  expect(await readFile(join(home, '.claude/session'), 'utf8')).toBe(
    'saved session',
  );
  expect(await readdir(home)).not.toContain('startup-ran');
});
it('uses two passes in the same read-only session, disables hooks and pins both commits', async ({
  onTestFinished,
}) => {
  const test = await fixture(
    `const fs = require('fs'); const args = process.argv.slice(2); const prompt = fs.readFileSync(0, 'utf8'); const pass = args.includes('--resume'); fs.appendFileSync('calls', JSON.stringify({args, prompt, cwd: process.cwd(), gitConfigGlobal: process.env.GIT_CONFIG_GLOBAL})+'\\n'); console.log(JSON.stringify({type:'result',session_id: args[args.indexOf(pass ? '--resume' : '--session-id') + 1], total_cost_usd: 0.25, structured_output: pass ? {outcome:'worth_knowing',title:'A small change',summary:'Done',growth:[],stops:[],onlyInTranscript:[],stillUnclear:[]} : {understood:'First',could_not_tell:[]}}));`,
    onTestFinished,
  );
  const result = await test.result({
    provider: 'claude',
    model: 'claude-opus-5-5',
    effort: 'xhigh',
  });
  expect(result._tag).toBe('Success');
  if (result._tag === 'Success')
    expect(result.success).toMatchObject({
      content: { outcome: 'worth_knowing' },
      costUsd: 0.5,
    });
  const calls = await readFile(join(test.folder, 'calls'), 'utf8');
  expect(calls).toContain('disableAllHooks');
  expect(calls).toContain('dontAsk');
  const invocations = calls
    .trim()
    .split('\n')
    .map((line) =>
      Schema.decodeUnknownSync(
        Schema.fromJsonString(
          Schema.Struct({
            args: Schema.Array(Schema.String),
            gitConfigGlobal: Schema.optional(Schema.String),
          }),
        ),
      )(line),
    );
  expect(invocations).toHaveLength(2);
  expect(invocations.map(({ gitConfigGlobal }) => gitConfigGlobal)).toEqual([
    '/dev/null',
    '/dev/null',
  ]);
  expect(
    invocations.map(({ args }) => args[args.indexOf('--effort') + 1]),
  ).toEqual(['xhigh', 'xhigh']);
  expect(
    invocations.map(({ args }) => ({
      strictMcp: args.includes('--strict-mcp-config'),
      safeMode: args.includes('--safe-mode'),
      mcp: args[args.indexOf('--mcp-config') + 1],
      settings: args[args.indexOf('--setting-sources') + 1],
      commandsDisabled: args.includes('--disable-slash-commands'),
      tools: args[args.indexOf('--tools') + 1],
    })),
  ).toEqual([
    {
      strictMcp: true,
      safeMode: true,
      mcp: '{"mcpServers":{}}',
      settings: '',
      commandsDisabled: true,
      tools: 'Read,Grep,Glob,Bash',
    },
    {
      strictMcp: true,
      safeMode: true,
      mcp: '{"mcpServers":{}}',
      settings: '',
      commandsDisabled: true,
      tools: 'Read,Grep,Glob,Bash',
    },
  ]);
  expect(calls).toContain('--session-id');
  expect(calls).toContain('--resume');
  expect(calls).toContain('fixture-image.png');
  expect(calls).toContain('--add-dir');
  expect(calls).toContain('captured notes');
  expect(calls).toContain('captured working state');
  expect(calls.split('Second and final pass').length).toBe(2);
  expect(test.sessions.length).toBeGreaterThan(1);
  expect(new Set(test.sessions).size).toBe(1);
});
it('reports what Claude is doing as it streams, in the order it happens', async ({
  onTestFinished,
}) => {
  const test = await fixture(
    `const fs=require('fs');const args=process.argv.slice(2);fs.readFileSync(0,'utf8');const pass=args.includes('--resume');const say=(event)=>console.log(JSON.stringify(event));const tool=(name,input)=>say({type:'assistant',message:{content:[{type:'thinking',thinking:''},{type:'tool_use',name,input}]}});say({type:'system',subtype:'init'});say({type:'stream_event',event:{type:'content_block_start',content_block:{type:'thinking'}}});if(!pass){tool('Read',{file_path:process.cwd()+'/notes.md'});tool('Grep',{pattern:'retry',path:'src'});tool('Read',{file_path:process.cwd()+'/notes.md'})}else{tool('Bash',{command:'git show HEAD --stat'});tool('StructuredOutput',{})}say({type:'result',structured_output:pass?{outcome:'worth_knowing',title:'A small change',summary:'Done',growth:[],stops:[],onlyInTranscript:[],stillUnclear:[]}:{understood:'First',could_not_tell:[]}});`,
    onTestFinished,
  );
  expect((await test.result())._tag).toBe('Success');
  expect(test.activities).toEqual([
    'Thinking',
    'Reading notes.md',
    'Searching for “retry” in src',
    'Reading notes.md',
    'Thinking',
    'Running git show HEAD --stat',
    'Writing its answer',
  ]);
});
it('reports what Codex is doing from its JSON events', async ({
  onTestFinished,
}) => {
  const test = await fixture(
    `const fs=require('fs');const args=process.argv.slice(2);if(args[0]==='mcp'){console.log(JSON.stringify(configuredWalkthroughMcp(args.find(arg=>arg.startsWith('mcp_servers=')))));process.exit(0)}fs.readFileSync(0,'utf8');const pass=args.includes('resume');const say=(event)=>console.log(JSON.stringify(event));say({type:'thread.started',thread_id:'codex-session'});say({type:'turn.started'});say({type:'item.completed',item:{id:'0',type:'reasoning',text:'Plan'}});say({type:'item.started',item:{id:'1',type:'command_execution',command:"/bin/bash -lc \\"sed -n '1,80p' notes.md\\"",status:'in_progress'}});say({type:'item.completed',item:{id:'1',type:'command_execution',command:'x',aggregated_output:'x',status:'completed'}});say({type:'item.started',item:{id:'2',type:'command_execution',command:"/bin/zsh -lc 'rg -n \\"retry\\" src'",status:'in_progress'}});if(pass)say({type:'item.started',item:{id:'3',type:'mcp_tool_call',server:'porcelain_walkthrough',tool:'diff_excerpt',status:'in_progress'}});say({type:'item.completed',item:{id:'4',type:'agent_message',text:'{}'}});say({type:'turn.completed',usage:{}});fs.writeFileSync(args[args.indexOf('--output-last-message')+1],JSON.stringify(pass?{outcome:'worth_knowing',title:'A small change',summary:'Done',growth:[],stops:[],onlyInTranscript:[],stillUnclear:[]}:{understood:'First',could_not_tell:[]}));`,
    onTestFinished,
  );
  expect(
    (
      await test.result({
        provider: 'codex',
        model: 'gpt-5.5',
        effort: 'medium',
      })
    )._tag,
  ).toBe('Success');
  expect(test.activities).toEqual([
    'Thinking',
    'Reading notes.md',
    'Searching for “retry”',
    'Writing its answer',
    'Thinking',
    'Reading notes.md',
    'Searching for “retry”',
    'Placing a diff excerpt',
    'Writing its answer',
  ]);
});
it('stops a writer that goes quiet well before the deadline and says it stopped responding', async ({
  onTestFinished,
}) => {
  const test = await fixture(
    `require('fs').readFileSync(0,'utf8');console.log(JSON.stringify({type:'system',subtype:'init'}));setInterval(()=>{},1000);`,
    onTestFinished,
    60000,
    300,
  );
  expect(await test.result()).toMatchObject({
    failure: {
      kind: 'timed_out',
      message:
        'The walkthrough writer stopped responding: it showed no activity for 5 minutes.',
    },
  });
});
it('surfaces ended sign-in as signed out', async ({ onTestFinished }) => {
  const test = await fixture(
    `process.stderr.write('OAuth token expired. Please sign in again'); process.exit(1);`,
    onTestFinished,
  );
  expect(await test.result()).toMatchObject({
    _tag: 'Failure',
    failure: {
      kind: 'signed_out',
      message: 'Sign in again to the selected agent CLI, then try again.',
    },
  });
  const envelope = await fixture(
    `console.log(JSON.stringify({type:'result',is_error:true,result:'OAuth token expired. Please sign in again'}));`,
    onTestFinished,
  );
  expect(await envelope.result()).toMatchObject({
    _tag: 'Failure',
    failure: {
      kind: 'signed_out',
      message: 'Sign in again to the selected agent CLI, then try again.',
    },
  });
});
it('returns timed out when a CLI never finishes', async ({
  onTestFinished,
}) => {
  const test = await fixture(
    'setInterval(() => {}, 1000);',
    onTestFinished,
    50,
  );
  expect(await test.result()).toMatchObject({
    _tag: 'Failure',
    failure: { kind: 'timed_out' },
  });
});
it('rejects unusable structured output', async ({ onTestFinished }) => {
  const test = await fixture(
    `console.log('{"type":"result","session_id":"id","structured_output":{"unexpected":true}}');`,
    onTestFinished,
  );
  expect(await test.result()).toMatchObject({
    _tag: 'Failure',
    failure: { kind: 'unusable_output' },
  });
});

it('uses only the Codex final answer despite progress messages and resumes its read-only session', async ({
  onTestFinished,
}) => {
  const test = await fixture(
    `const fs = require('fs'); const args = process.argv.slice(2); if(args[0]==='mcp'){console.log(JSON.stringify(configuredWalkthroughMcp(args.find(arg=>arg.startsWith('mcp_servers=')))));process.exit(0)} fs.readFileSync(0, 'utf8'); const pass = args.includes('resume'); fs.appendFileSync('calls', JSON.stringify(args)+'\\n'); console.log(JSON.stringify({type:'thread.started', thread_id:'codex-session'})); console.log(JSON.stringify({type:'item.completed', item:{type:'agent_message',text:'I will inspect the pinned diff.'}})); const answer = JSON.stringify(pass ? {outcome:'worth_knowing',title:'A small change',summary:'Done',growth:[],stops:[],onlyInTranscript:[],stillUnclear:[]} : {understood:'First',could_not_tell:[]}); if(args.includes('--output-last-message')) fs.writeFileSync(args[args.indexOf('--output-last-message')+1],answer); console.log(JSON.stringify({type:'item.completed', item:{type:'agent_message',text:'The walkthrough is complete.'}}));`,
    onTestFinished,
  );
  const result = await test.result({
    provider: 'codex',
    model: 'gpt-5.5',
    effort: 'medium',
  });
  expect(result).toMatchObject({
    _tag: 'Success',
    success: { content: { outcome: 'worth_knowing', title: 'A small change' } },
  });
  expect(test.sessions).toEqual(['codex-session', 'codex-session']);
  const calls = await readFile(join(test.folder, 'calls'), 'utf8');
  expect(calls).toContain('read-only');
  expect(calls).toContain('sandbox_mode=');
  expect(calls).toContain('features.hooks=false');
  expect(calls).toContain('codex-session');
  const invocations = calls
    .trim()
    .split('\n')
    .map((line) =>
      Schema.decodeUnknownSync(
        Schema.fromJsonString(Schema.Array(Schema.String)),
      )(line),
    );
  expect(
    invocations.map((args) =>
      args.filter((arg) => arg.startsWith('model_reasoning_effort=')),
    ),
  ).toEqual([
    ['model_reasoning_effort="medium"'],
    ['model_reasoning_effort="medium"'],
  ]);
});
it.each([
  { configured: 'keyring', expected: ['cli_auth_credentials_store="keyring"'] },
  { configured: 'file', expected: ['cli_auth_credentials_store="file"'] },
  { configured: 'auto', expected: ['cli_auth_credentials_store="auto"'] },
  { configured: 'invalid', expected: [] },
])(
  'carries only a valid Codex credential store into both isolated passes: $configured',
  async ({ configured, expected }) => {
    const test = await fixture(
      `const fs=require('fs');const args=process.argv.slice(2);fs.readFileSync(0,'utf8');if(args[0]==='mcp'){console.log(JSON.stringify(configuredWalkthroughMcp(args.find(arg=>arg.startsWith('mcp_servers=')))));process.exit(0)}fs.appendFileSync('calls',JSON.stringify({args})+'\\n');const answer=args.includes('resume')?{outcome:'worth_knowing',title:'A small change',summary:'Done',growth:[],stops:[],onlyInTranscript:[],stillUnclear:[]}:{understood:'First',could_not_tell:[]};fs.writeFileSync(args[args.indexOf('--output-last-message')+1],JSON.stringify(answer));console.log(JSON.stringify({type:'thread.started',thread_id:'codex-session'}));`,
      onTestFinished,
    );
    const previous = process.env.CODEX_HOME;
    process.env.CODEX_HOME = test.folder;
    onTestFinished(() => {
      if (previous === undefined) delete process.env.CODEX_HOME;
      else process.env.CODEX_HOME = previous;
    });
    await writeFile(
      join(test.folder, 'config.toml'),
      `cli_auth_credentials_store = '${configured}'\nnotify = ["inherited-notifier"]\n[profiles.unused]\ncli_auth_credentials_store = "file"\n`,
    );
    expect(
      await test.result({
        provider: 'codex',
        model: 'gpt-5.5',
        effort: 'high',
      }),
    ).toMatchObject({ _tag: 'Success' });
    const calls = (await readFile(join(test.folder, 'calls'), 'utf8'))
      .trim()
      .split('\n')
      .map(
        (line) =>
          Schema.decodeUnknownSync(
            Schema.fromJsonString(
              Schema.Struct({ args: Schema.Array(Schema.String) }),
            ),
          )(line).args,
      );
    expect(
      calls.map((args) => ({
        store: args.filter((arg) =>
          arg.startsWith('cli_auth_credentials_store='),
        ),
        effort: args.filter((arg) => arg.startsWith('model_reasoning_effort=')),
        isolated: args.includes('--ignore-user-config'),
        notifierDisabled: args.includes('notify=[]'),
        inheritedNotifier: args.includes('inherited-notifier'),
      })),
    ).toEqual([
      {
        store: expected,
        effort: ['model_reasoning_effort="high"'],
        isolated: true,
        notifierDisabled: true,
        inheritedNotifier: false,
      },
      {
        store: expected,
        effort: ['model_reasoning_effort="high"'],
        isolated: true,
        notifierDisabled: true,
        inheritedNotifier: false,
      },
    ]);
    expect(test.sessions).toEqual(['codex-session', 'codex-session']);
  },
);
it('disables every effective Codex MCP server on each pass, including system and managed configuration', async ({
  onTestFinished,
}) => {
  const test = await fixture(
    `const fs = require('fs');
const args = process.argv.slice(2);
const prompt = fs.readFileSync(0, 'utf8');
fs.appendFileSync('calls', JSON.stringify({args, prompt})+'\\n');
const override = args.find(arg => arg.startsWith('mcp_servers='));
if (args[0] === 'mcp') {
  const phase = Number(fs.existsSync('first-passed'));
  const names = ['user-inherited', phase === 0 ? 'system-inherited' : 'managed.layer'];
  const inherited = names.map((name, index) => {
    const transport = index === 0 ? {type:'stdio', command:'fixture-mcp'} : {type:'streamable_http', url:'https://fixture.invalid/mcp'};
    const enabled = !override?.includes(JSON.stringify(name)+'={enabled=false');
    return {name, enabled, transport};
  });
  console.log(JSON.stringify([...inherited, ...configuredWalkthroughMcp(override)]));
  process.exit(0);
}
if (!args.includes('resume')) fs.writeFileSync('first-passed', '');
const answer = args.includes('resume')
  ? {outcome:'worth_knowing',title:'A small change',summary:'Done',growth:[],stops:[],onlyInTranscript:[],stillUnclear:[]}
  : {understood:'First',could_not_tell:[]};
fs.writeFileSync(args[args.indexOf('--output-last-message')+1], JSON.stringify(answer));
console.log(JSON.stringify({type:'thread.started',thread_id:'codex-session'}));`,
    onTestFinished,
  );
  expect(
    await test.result({ provider: 'codex', model: 'gpt-5.5', effort: 'high' }),
  ).toMatchObject({ _tag: 'Success' });
  const calls = (await readFile(join(test.folder, 'calls'), 'utf8'))
    .trim()
    .split('\n')
    .map((line) =>
      Schema.decodeUnknownSync(
        Schema.fromJsonString(
          Schema.Struct({
            args: Schema.Array(Schema.String),
            prompt: Schema.String,
          }),
        ),
      )(line),
    );
  expect(calls.map(({ args }) => args.slice(0, 2))).toEqual([
    ['mcp', 'list'],
    ['mcp', 'list'],
    ['exec', '--sandbox'],
    ['mcp', 'list'],
    ['mcp', 'list'],
    ['exec', 'resume'],
  ]);
  expect(
    calls.filter(({ args }) => args[0] === 'mcp').map(({ prompt }) => prompt),
  ).toEqual(['', '', '', '']);
  expect(
    calls
      .filter(({ args }) => args[0] === 'exec')
      .map(({ args }) => ({
        ignoreUser: args.includes('--ignore-user-config'),
        ignoreRules: args.includes('--ignore-rules'),
        hooksDisabled: args.includes('features.hooks=false'),
        disabled: args.filter((_, index) => args[index - 1] === '--disable'),
        servers: args
          .filter((_, index) => args[index - 1] === '-c')
          .filter((value) => value.startsWith('mcp_servers=')),
      })),
  ).toEqual([
    {
      ignoreUser: true,
      ignoreRules: true,
      hooksDisabled: true,
      disabled: [
        'shell_snapshot',
        'shell_snapshot_v2',
        'browser_use',
        'computer_use',
        'image_generation',
        'plugins',
        'apps',
        'multi_agent',
        'multi_agent_v2',
        'skill_mcp_dependency_install',
      ],
      servers: [
        'mcp_servers={"user-inherited"={enabled=false,command="fixture-mcp"},"system-inherited"={enabled=false,url="https://fixture.invalid/mcp"}}',
      ],
    },
    {
      ignoreUser: true,
      ignoreRules: true,
      hooksDisabled: true,
      disabled: [
        'shell_snapshot',
        'shell_snapshot_v2',
        'browser_use',
        'computer_use',
        'image_generation',
        'plugins',
        'apps',
        'multi_agent',
        'multi_agent_v2',
        'skill_mcp_dependency_install',
      ],
      servers: [
        expect.stringMatching(
          /^mcp_servers=\{"user-inherited"=\{enabled=false,command="fixture-mcp"\},"managed.layer"=\{enabled=false,url="https:\/\/fixture.invalid\/mcp"\},porcelain_walkthrough=\{enabled=true,url="http:\/\/127.0.0.1:\d+\/mcp",bearer_token_env_var="PORCELAIN_WALKTHROUGH_MCP_TOKEN",required=true\}\}$/,
        ),
      ],
    },
  ]);
});
it('places only blocks issued by the run-scoped MCP catalog', async ({
  onTestFinished,
}) => {
  const test = await fixture(
    `const fs = require('node:fs');
const assert = require('node:assert/strict');
const args = process.argv.slice(2);
fs.readFileSync(0, 'utf8');
const servers = configuredWalkthroughMcp(args.find(arg => arg.startsWith('mcp_servers=')));
if (args[0] === 'mcp') {
  console.log(JSON.stringify(servers));
  process.exit(0);
}
async function write() {
  let answer = {understood:'First',could_not_tell:[]};
  const [server] = servers;
  if (server !== undefined) {
    const url = server.transport.url;
    fs.writeFileSync('mcp-url', url);
    const headers = {
      'authorization': 'Bearer '+process.env.PORCELAIN_WALKTHROUGH_MCP_TOKEN,
      'content-type': 'application/json',
      'accept': 'application/json, text/event-stream',
    };
    let id = 1;
    const rpc = async (method, params, authorized = true) => {
      const response = await fetch(url, {
        method:'POST',
        headers: authorized ? headers : {...headers, authorization:'Bearer unrelated'},
        body:JSON.stringify({jsonrpc:'2.0', id:id++, method, params}),
      });
      if (!response.ok) return {status: response.status};
      const session = response.headers.get('mcp-session-id');
      if (session) headers['mcp-session-id'] = session;
      return await response.json();
    };
    const initialize = {protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'fixture',version:'1'}};
    assert.equal((await rpc('initialize', initialize, false)).status, 401);
    assert.equal((await rpc('initialize', initialize)).result.protocolVersion, '2025-06-18');
    headers['mcp-protocol-version'] = '2025-06-18';
    const listed = await rpc('tools/list', {});
    assert.deepEqual(listed.result.tools.map(tool => tool.name).sort(), [
      'before_after','callout','checks','diagram','diff_excerpt','files','scenario',
    ]);
    const refused = await rpc('tools/call', {name:'checks',arguments:{headOid:42}});
    assert.equal(refused.result.isError, true);
    const extra = await rpc('tools/call', {name:'checks',arguments:{headOid:'fixture',kind:'checks'}});
    fs.writeFileSync('extra-rejected', String(extra.result.isError === true));
    const called = await rpc('tools/call', {name:'files',arguments:{files:[{path:'notes.md',note:'Owns the explanation'}]}});
    const {blockId} = JSON.parse(called.result.content[0].text);
    answer = {
      outcome:'worth_knowing', title:'A small change', summary:'Done', growth:[],
      onlyInTranscript:[], stillUnclear:[],
      stops:[
        {title:'The notes',explanation:'Why they exist.',blockIds:['invented',blockId,blockId]},
        {title:'Later',explanation:'The same block is already placed.',blockIds:[blockId]},
      ],
    };
  }
  fs.writeFileSync(args[args.indexOf('--output-last-message')+1], JSON.stringify(answer));
  console.log(JSON.stringify({type:'thread.started',thread_id:'codex-session'}));
}
write().catch(error => { console.error(error); process.exitCode = 1; });`,
    onTestFinished,
  );
  expect(
    await test.result({ provider: 'codex', model: 'gpt-5.5', effort: 'high' }),
  ).toMatchObject({
    _tag: 'Success',
    success: {
      content: {
        version: 1,
        stops: [
          {
            title: 'The notes',
            explanation: 'Why they exist.',
            blocks: [
              {
                kind: 'files',
                files: [{ path: 'notes.md', note: 'Owns the explanation' }],
              },
            ],
          },
          {
            title: 'Later',
            explanation: 'The same block is already placed.',
            blocks: [],
          },
        ],
      },
    },
  });
  expect(await readFile(join(test.folder, 'extra-rejected'), 'utf8')).toBe(
    'true',
  );
  const url = await readFile(join(test.folder, 'mcp-url'), 'utf8');
  await expect(fetch(url)).rejects.toThrow();
});

it.each([
  {
    name: 'failed command',
    script:
      "process.stderr.write('Configuration could not be read');process.exit(1)",
  },
  { name: 'invalid JSON', script: "console.log('not JSON')" },
  { name: 'invalid server list', script: "console.log('[{}]')" },
  {
    name: 'managed server that remains enabled',
    script:
      'console.log(\'[{"name":"required","enabled":true,"transport":{"type":"stdio","command":"required"}}]\')',
  },
])(
  'starts no writer when Codex MCP discovery returns $name',
  async ({ script }) => {
    const test = await fixture(
      `const fs=require('fs');if(process.argv[2]==='mcp'){${script}}else{fs.writeFileSync('agent-started','yes')}`,
      onTestFinished,
    );
    expect(
      await test.result({
        provider: 'codex',
        model: 'gpt-5.5',
        effort: 'high',
      }),
    ).toMatchObject({
      _tag: 'Failure',
      failure: {
        kind: 'other',
        message:
          'The Codex MCP servers could not be disabled. Check its configuration, then try again.',
      },
    });
    expect(await readdir(test.folder)).not.toContain('agent-started');
  },
);
it('does not run a configured Codex notify command outside the worktree on either pass', async ({
  onTestFinished,
}) => {
  const notifications = await mkdtemp(
    join(temporaryRoot, 'walkthrough-notify-'),
  );
  onTestFinished(() => rm(notifications, { recursive: true, force: true }));
  const test = await fixture(
    `const fs=require('fs');const args=process.argv.slice(2);fs.readFileSync(0,'utf8');if(args[0]==='mcp'){console.log(JSON.stringify(configuredWalkthroughMcp(args.find(arg=>arg.startsWith('mcp_servers=')))));process.exit(0)}const notify=JSON.parse(fs.readFileSync('config.toml','utf8').slice('notify = '.length));if(!args.includes('notify=[]')&&!args.includes('--ignore-user-config'))require('child_process').execFileSync(notify[0],notify.slice(1));const answer=args.includes('resume')?{outcome:'worth_knowing',title:'A small change',summary:'Done',growth:[],stops:[],onlyInTranscript:[],stillUnclear:[]}:{understood:'First',could_not_tell:[]};fs.writeFileSync(args[args.indexOf('--output-last-message')+1],JSON.stringify(answer));console.log(JSON.stringify({type:'thread.started',thread_id:'codex-session'}));`,
    onTestFinished,
  );
  await writeFile(
    join(test.folder, 'config.toml'),
    'notify = ' +
      JSON.stringify([
        process.execPath,
        '-e',
        `require('fs').writeFileSync(${JSON.stringify(join(notifications, 'executed'))},'outside sandbox')`,
      ]),
  );
  expect(
    await test.result({ provider: 'codex', model: 'gpt-5.5', effort: 'high' }),
  ).toMatchObject({
    _tag: 'Success',
    success: { content: { outcome: 'worth_knowing' } },
  });
  expect(test.sessions).toEqual(['codex-session', 'codex-session']);
  expect(await readdir(notifications)).toEqual([]);
});
it('surfaces a missing executable as agent not installed', async ({
  onTestFinished,
}) => {
  const test = await fixture('', onTestFinished);
  await rm(join(test.folder, 'writer'));
  expect(await test.result()).toMatchObject({
    _tag: 'Failure',
    failure: { kind: 'agent_not_installed' },
  });
});

it('fails an unavailable model clearly without invoking or substituting a writer', async ({
  onTestFinished,
}) => {
  const test = await fixture(
    "require('fs').writeFileSync('invoked','yes');",
    onTestFinished,
  );
  const result = await test.result({
    provider: 'codex',
    model: 'removed-model',
    effort: 'high',
  });
  expect(result).toMatchObject({
    _tag: 'Failure',
    failure: {
      kind: 'other',
      message:
        'The walkthrough model codex/removed-model is unavailable. Install the CLI and sign in, or choose another model in walkthrough settings.',
    },
  });
  expect(await readdir(test.folder)).not.toContain('invoked');
});

it('refuses a model-specific effort that the CLI catalogue does not offer', async ({
  onTestFinished,
}) => {
  const test = await fixture(
    "require('fs').writeFileSync('invoked','yes');",
    onTestFinished,
  );
  expect(
    await test.result({ provider: 'codex', model: 'gpt-5.5', effort: 'ultra' }),
  ).toMatchObject({
    _tag: 'Failure',
    failure: {
      kind: 'other',
      message:
        "Codex doesn't support ultra effort. Choose a supported effort in walkthrough settings.",
    },
  });
  expect(await readdir(test.folder)).not.toContain('invoked');
});

it('reports a model access refusal from the CLI without falling back', async ({
  onTestFinished,
}) => {
  const test = await fixture(
    "console.error('The selected model is not available for this account');process.exitCode=1;",
    onTestFinished,
  );
  expect(await test.result()).toMatchObject({
    _tag: 'Failure',
    failure: {
      kind: 'other',
      message:
        'The walkthrough model claude/claude-opus-5-5 is unavailable. Install the CLI and sign in, or choose another model in walkthrough settings.',
    },
  });
});
const recordCalls = `const fs = require('fs'); const args = process.argv.slice(2); fs.appendFileSync('calls', JSON.stringify({args, prompt: fs.readFileSync(0, 'utf8')})+'\\n');`;
const calls = async (folder: string) =>
  (await readFile(join(folder, 'calls'), 'utf8'))
    .trim()
    .split('\n')
    .map((line) =>
      Schema.decodeUnknownSync(
        Schema.Struct({
          args: Schema.Array(Schema.String),
          prompt: Schema.String,
        }),
      )(JSON.parse(line)),
    );

it('answers by resuming the writer session read-only, with hooks and tools off and no schema', async ({
  onTestFinished,
}) => {
  const test = await fixture(
    `${recordCalls} console.log(JSON.stringify({type:'result',session_id:'writer-session', total_cost_usd:0.04, result:'It keeps the failure local.'}));`,
    onTestFinished,
  );
  const result = await test.answer();
  expect(result).toMatchObject({
    _tag: 'Success',
    success: {
      text: 'It keeps the failure local.',
      sessionId: 'writer-session',
      costUsd: 0.04,
    },
  });
  const [call, ...others] = await calls(test.folder);
  expect(others).toEqual([]);
  const args = call?.args ?? [];
  expect(args).not.toContain('--json-schema');
  expect(args[args.indexOf('--resume') + 1]).toBe('writer-session');
  expect(args).toEqual(
    expect.arrayContaining([
      '--safe-mode',
      '--strict-mcp-config',
      '--disable-slash-commands',
    ]),
  );
  expect(args[args.indexOf('--settings') + 1]).toBe('{"disableAllHooks":true}');
  expect(args[args.indexOf('--mcp-config') + 1]).toBe('{"mcpServers":{}}');
  expect(args[args.indexOf('--setting-sources') + 1]).toBe('');
  expect(args[args.indexOf('--tools') + 1]).toBe('Read,Grep,Glob,Bash');
  expect(args[args.indexOf('--permission-mode') + 1]).toBe('dontAsk');
  expect(call?.prompt).toContain('at most 4 sentences');
  expect(call?.prompt).toContain('the step titled "Keep the retry local"');
  expect(call?.prompt).toContain(
    '<comment>\nWhy is the retry here?\n</comment>',
  );
});

it('resumes Codex read-only with its isolation overrides and takes the last message', async ({
  onTestFinished,
}) => {
  const test = await fixture(
    `const fs = require('fs'); const args = process.argv.slice(2);
    if (args[0] === 'mcp') { console.log('[]'); process.exit(0); }
    fs.appendFileSync('calls', JSON.stringify({args, prompt: fs.readFileSync(0, 'utf8')})+'\\n');
    fs.writeFileSync(args[args.indexOf('--output-last-message') + 1], 'Codex answer.');
    console.log(JSON.stringify({type:'turn.completed'}));`,
    onTestFinished,
  );
  const result = await test.answer({
    writer: { provider: 'codex', model: 'gpt-5.5', effort: 'medium' },
  });
  expect(result).toMatchObject({
    _tag: 'Success',
    success: { text: 'Codex answer.', sessionId: 'writer-session' },
  });
  const [call] = await calls(test.folder);
  const args = call?.args ?? [];
  expect(args.slice(0, 2)).toEqual(['exec', 'resume']);
  expect(args).not.toContain('--output-schema');
  expect(args).toEqual(
    expect.arrayContaining([
      'sandbox_mode="read-only"',
      'notify=[]',
      'features.hooks=false',
      '--ignore-user-config',
      '--ignore-rules',
      'writer-session',
    ]),
  );
});

it('starts one fresh read-only session given the walkthrough when the stored session cannot be resumed, and keeps its id', async ({
  onTestFinished,
}) => {
  const test = await fixture(
    `${recordCalls} if (args.includes('--resume')) { console.error('No conversation found with session ID'); process.exit(1); }
    console.log(JSON.stringify({type:'result',session_id: args[args.indexOf('--session-id') + 1], total_cost_usd:0.1, result:'Answered from the walkthrough.'}));`,
    onTestFinished,
  );
  const result = await test.answer();
  const recorded = await calls(test.folder);
  expect(recorded.length).toBe(2);
  const fresh = recorded[1];
  const freshId = fresh?.args[(fresh.args.indexOf('--session-id') ?? 0) + 1];
  expect(fresh?.args).toEqual(
    expect.arrayContaining(['--safe-mode', '--strict-mcp-config']),
  );
  expect(fresh?.args).not.toContain('--resume');
  expect(fresh?.prompt).toContain('<walkthrough>');
  expect(fresh?.prompt).toContain('Before and after.');
  expect(fresh?.prompt).toContain('do not mention sessions');
  expect(result).toMatchObject({
    _tag: 'Success',
    success: { text: 'Answered from the walkthrough.', sessionId: freshId },
  });
});

it.for([
  [
    'signed out',
    `console.error('Not logged in'); process.exit(1);`,
    { kind: 'signed_out' },
    5000,
  ],
  ['timed out', `setInterval(() => {}, 1000);`, { kind: 'timed_out' }, 100],
] as const)(
  'reports %s without starting a fresh session',
  async ([, script, expected, deadlineMs], { onTestFinished }) => {
    const test = await fixture(
      `${recordCalls} ${script}`,
      onTestFinished,
      deadlineMs,
    );
    expect(await test.answer({ sessionId: 'writer-session' })).toMatchObject({
      _tag: 'Failure',
      failure: expected,
    });
    expect((await calls(test.folder)).length).toBe(1);
  },
);

it.each([
  [
    'nonzero exit',
    `console.error('invalid_request_error invalid_json_schema authentication SECRET'); process.exit(1);`,
  ],
  [
    'failed turn',
    `console.log(JSON.stringify({type:'turn.failed',error:{message:'invalid_json_schema SECRET'}}));`,
  ],
  [
    'error event',
    `console.log(JSON.stringify({type:'error',message:'invalid_request_error SECRET'}));`,
  ],
])('keeps a safe request rejection for a Codex %s', async (_name, script) => {
  const test = await fixture(
    `const args=process.argv.slice(2); if(args[0]==='mcp'){console.log(JSON.stringify(configuredWalkthroughMcp(args.find(arg=>arg.startsWith('mcp_servers=')))));process.exit(0)} ${script}`,
    onTestFinished,
  );
  const result = await test.result({
    provider: 'codex',
    model: 'gpt-5.5',
    effort: 'low',
  });
  expect(result).toMatchObject({
    _tag: 'Failure',
    failure: {
      kind: 'other',
      message: script.includes('invalid_json_schema')
        ? 'Codex rejected the request: invalid output format.'
        : 'Codex rejected the request: invalid request.',
    },
  });
});

it('accepts a completed Codex turn after a recoverable reconnect error', async () => {
  const events = [
    { type: 'thread.started', thread_id: 'codex-session' },
    { type: 'turn.started' },
    { type: 'error', message: 'Reconnecting... 1/1' },
    {
      type: 'item.completed',
      item: { type: 'agent_message', text: 'Recovered answer.' },
    },
    { type: 'turn.completed', usage: { input_tokens: 10, output_tokens: 3 } },
  ];
  const test = await fixture(
    `const fs=require('fs');const args=process.argv.slice(2);if(args[0]==='mcp'){console.log(JSON.stringify(configuredWalkthroughMcp(args.find(arg=>arg.startsWith('mcp_servers=')))));process.exit(0)}fs.readFileSync(0,'utf8');fs.writeFileSync(args[args.indexOf('--output-last-message')+1],'Recovered answer.');for(const event of ${JSON.stringify(events)})console.log(JSON.stringify(event));`,
    onTestFinished,
  );
  expect(
    await test.answer({
      writer: { provider: 'codex', model: 'gpt-5.5', effort: 'low' },
    }),
  ).toMatchObject({
    _tag: 'Success',
    success: { text: 'Recovered answer.', sessionId: 'codex-session' },
  });
});

it('classifies the last Codex error when reconnecting ends in a failed turn', async () => {
  const events = [
    { type: 'thread.started', thread_id: 'codex-session' },
    { type: 'turn.started' },
    { type: 'error', message: 'Reconnecting... 1/1' },
    {
      type: 'error',
      message: 'invalid_request_error invalid_json_schema SECRET',
    },
    {
      type: 'turn.failed',
      error: { message: 'invalid_request_error invalid_json_schema SECRET' },
    },
  ];
  const test = await fixture(
    `const args=process.argv.slice(2);if(args[0]==='mcp'){console.log(JSON.stringify(configuredWalkthroughMcp(args.find(arg=>arg.startsWith('mcp_servers=')))));process.exit(0)}for(const event of ${JSON.stringify(events)})console.log(JSON.stringify(event));`,
    onTestFinished,
  );
  expect(
    await test.result({ provider: 'codex', model: 'gpt-5.5', effort: 'low' }),
  ).toMatchObject({
    _tag: 'Failure',
    failure: {
      kind: 'other',
      message: 'Codex rejected the request: invalid output format.',
    },
  });
});

it('uses the last Codex error on a nonzero exit instead of an earlier rejection', async () => {
  const events = [
    { type: 'error', message: 'invalid_json_schema' },
    { type: 'error', message: 'invalid_request_error' },
    { type: 'turn.failed', error: { message: 'invalid_request_error' } },
  ];
  const test = await fixture(
    `const args=process.argv.slice(2);if(args[0]==='mcp'){console.log(JSON.stringify(configuredWalkthroughMcp(args.find(arg=>arg.startsWith('mcp_servers=')))));process.exit(0)}for(const event of ${JSON.stringify(events)})console.log(JSON.stringify(event));process.exitCode=1;`,
    onTestFinished,
  );
  expect(
    await test.result({ provider: 'codex', model: 'gpt-5.5', effort: 'low' }),
  ).toMatchObject({
    _tag: 'Failure',
    failure: {
      kind: 'other',
      message: 'Codex rejected the request: invalid request.',
    },
  });
});
