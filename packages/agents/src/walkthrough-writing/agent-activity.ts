import { relative, isAbsolute } from 'node:path';
import { Option, Schema } from 'effect';

const MAX_LENGTH = 140;

const toolUseSchema = Schema.Struct({
  type: Schema.Literal('tool_use'),
  name: Schema.String,
  input: Schema.Record(Schema.String, Schema.Unknown),
});
const claudeEventSchema = Schema.Union([
  Schema.Struct({
    type: Schema.Literal('assistant'),
    message: Schema.Struct({
      content: Schema.Array(
        Schema.Union([toolUseSchema, Schema.Struct({ type: Schema.String })]),
      ),
    }),
  }),
  Schema.Struct({
    type: Schema.Literal('stream_event'),
    event: Schema.Struct({
      type: Schema.Literal('content_block_start'),
      content_block: Schema.Struct({ type: Schema.Literal('thinking') }),
    }),
  }),
]);
const codexItemSchema = Schema.Union([
  Schema.Struct({
    type: Schema.Literal('command_execution'),
    command: Schema.String,
  }),
  Schema.Struct({ type: Schema.Literal('mcp_tool_call'), tool: Schema.String }),
  Schema.Struct({
    type: Schema.Literals(['reasoning', 'agent_message']),
  }),
]);
const codexEventSchema = Schema.Union([
  Schema.Struct({
    type: Schema.Literal('item.started'),
    item: codexItemSchema,
  }),
  Schema.Struct({
    type: Schema.Literal('item.completed'),
    item: Schema.Struct({
      type: Schema.Literals(['reasoning', 'agent_message']),
    }),
  }),
]);
const decodeClaude = Schema.decodeUnknownOption(claudeEventSchema);
const decodeCodex = Schema.decodeUnknownOption(codexEventSchema);

const oneLine = (text: string) => {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length > MAX_LENGTH ? `${line.slice(0, MAX_LENGTH - 1)}…` : line;
};
const inWorktree = (worktreePath: string, path: string) => {
  const inside = isAbsolute(path) ? relative(worktreePath, path) : path;
  return inside === '' ? 'the worktree' : inside;
};
const text = (input: Record<string, unknown>, key: string) => {
  const value = input[key];
  return typeof value === 'string' && value.trim() !== '' ? value : undefined;
};

const claudeTool = (
  worktreePath: string,
  name: string,
  input: Record<string, unknown>,
) => {
  const path = text(input, 'file_path') ?? text(input, 'path');
  const where =
    path === undefined ? '' : ` in ${inWorktree(worktreePath, path)}`;
  switch (name) {
    case 'Read':
      return path === undefined
        ? 'Reading a file'
        : `Reading ${inWorktree(worktreePath, path)}`;
    case 'Grep':
      return `Searching for “${text(input, 'pattern') ?? ''}”${where}`;
    case 'Glob':
      return `Finding files matching ${text(input, 'pattern') ?? ''}${where}`;
    case 'Bash':
      return `Running ${text(input, 'command') ?? 'a command'}`;
    case 'StructuredOutput':
      return 'Writing its answer';
    default:
      return `Using ${name}`;
  }
};

export const claudeActivity = (
  worktreePath: string,
  event: unknown,
): string | undefined =>
  Option.match(decodeClaude(event), {
    onNone: () => undefined,
    onSome: (decoded) => {
      if (decoded.type === 'stream_event') return 'Thinking';
      const tools = decoded.message.content.flatMap((block) =>
        'name' in block ? [block] : [],
      );
      const last = tools.at(-1);
      return last === undefined
        ? undefined
        : oneLine(claudeTool(worktreePath, last.name, last.input));
    },
  });

const shellCommand = (command: string) =>
  /^(?:\S*\/)?(?:ba|z)?sh -l?c (['"])([\s\S]*)\1$/.exec(command)?.[2] ??
  command;
const READ_COMMAND =
  /^(?:cat|nl -ba|sed -n ['"]?[\d,]+p['"]?|head(?: -n ?\d+)?|tail(?: -n ?\d+)?) ['"]?([^\s'"|;&]+)['"]?$/;
const SEARCH_COMMAND = /^(?:rg|grep)(?: -\S+)* (['"])(.+?)\1/;

const codexCommand = (worktreePath: string, command: string) => {
  const inner = shellCommand(command.trim()).trim();
  const read = READ_COMMAND.exec(inner)?.[1];
  if (read !== undefined) return `Reading ${inWorktree(worktreePath, read)}`;
  const search = SEARCH_COMMAND.exec(inner)?.[2];
  if (search !== undefined) return `Searching for “${search}”`;
  return `Running ${inner}`;
};

export const codexActivity = (
  worktreePath: string,
  event: unknown,
): string | undefined =>
  Option.match(decodeCodex(event), {
    onNone: () => undefined,
    onSome: (decoded) => {
      const item = decoded.item;
      switch (item.type) {
        case 'command_execution':
          return oneLine(codexCommand(worktreePath, item.command));
        case 'mcp_tool_call':
          return oneLine(`Placing a ${item.tool.replaceAll('_', ' ')}`);
        case 'reasoning':
          return 'Thinking';
        case 'agent_message':
          return 'Writing its answer';
      }
    },
  });
