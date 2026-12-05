import { Schema } from 'effect';
import type { ReactNode } from 'react';

const lines = Schema.fromJsonString(
  Schema.Array(
    Schema.Struct({
      id: Schema.String,
      text: Schema.String,
      kind: Schema.optional(Schema.String),
    }),
  ),
);
const blocks = Schema.fromJsonString(
  Schema.Array(
    Schema.Struct({
      id: Schema.Number,
      runs: Schema.Array(Schema.Struct({ text: Schema.String })),
    }),
  ),
);

function CodeSurface({ data }: { data?: string }) {
  return (
    <pre data-native-view="CodeSurface">
      {Schema.decodeUnknownSync(lines)(data ?? '[]').map((line) => (
        <div key={line.id} data-kind={line.kind}>
          {line.text}
        </div>
      ))}
    </pre>
  );
}

function MarkdownSurface({ data }: { data?: string }) {
  return (
    <article data-native-view="MarkdownSurface">
      {Schema.decodeUnknownSync(blocks)(data ?? '[]').map((block) => (
        <p key={block.id}>{block.runs.map((run) => run.text).join('')}</p>
      ))}
    </article>
  );
}

function HtmlSurface({ html }: { html?: string }) {
  return <article data-native-view="HtmlSurface">{html}</article>;
}

function NativeView({ children }: { children?: ReactNode }) {
  return <div data-native-view="unknown">{children}</div>;
}

const views: Record<
  string,
  (props: { data?: string; html?: string }) => ReactNode
> = {
  CodeSurface,
  MarkdownSurface,
  HtmlSurface,
};

export function requireNativeView(_module: string, name: string) {
  return views[name] ?? NativeView;
}

const keyboard = {
  setCommands: () => Promise.resolve(),
  addListener: () => ({ remove: () => undefined }),
};

const modules: Record<string, object> = { PorcelainKeyboard: keyboard };

export function requireNativeModule(name: string) {
  const module = modules[name];
  if (!module)
    throw new Error(
      `Phone screen tests have no stand-in for the native module ${name}.`,
    );
  return module;
}
