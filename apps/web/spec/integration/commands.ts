import { commands } from 'vite-plus/test/browser';
import type {
  CodingToolReplies,
  PairingParts,
  ProjectHomeStep,
  RepoFixture,
  RepoStep,
  ServerAnswer,
  ServerHit,
  ServerName,
  ServerRead,
} from '../kit/protocol.ts';

declare module 'vitest/browser' {
  interface BrowserCommands {
    porcelainWalkthroughBlocks: () => Promise<string>;
    porcelainWalkthroughConversations: (
      action:
        | 'pr'
        | 'no-pr'
        | 'fail'
        | 'recover'
        | 'posts'
        | 'running-update'
        | 'failed-update'
        | 'reject-send'
        | 'other-worktree'
        | 'revision'
        | 'legacy-line'
        | 'two-branches',
    ) => Promise<string>;
    porcelainProfileMarkdownAutosave: (
      path: string,
      markdown: string,
      heading: string,
    ) => Promise<{ editing: number; reading: number }>;
    porcelainCollectGarbage: () => Promise<void>;
    porcelainAllowClipboardRead: () => Promise<void>;
    porcelainPressPageCorner: () => Promise<void>;
    porcelainPressGutterUtility: () => Promise<void>;
    porcelainReplaceEditorContent: (
      selector: string,
      text: string,
    ) => Promise<void>;
    porcelainStart: (sample?: 'git-interruption') => Promise<void>;
    porcelainStop: (name: string) => Promise<string[]>;
    porcelainRead: (request: ServerRead) => Promise<ServerAnswer>;
    porcelainRepo: (step: RepoStep, server: ServerName) => Promise<string>;
    porcelainFixture: (server: ServerName) => Promise<RepoFixture>;
    porcelainPairingLink: (
      label: string,
      server: ServerName,
      trusted?: boolean,
    ) => Promise<PairingParts>;
    porcelainHits: (server: ServerName) => Promise<ServerHit[]>;
    porcelainProjectHome: (
      step: ProjectHomeStep,
      server: ServerName,
    ) => Promise<string>;
    porcelainCodexEffort: (supportsHigh: boolean) => Promise<void>;
    porcelainCodingTool: () => Promise<CodingToolReplies>;
  }
}

export const host = commands;

export function profileMarkdownAutosave(
  path: string,
  markdown: string,
  heading: string,
) {
  return host.porcelainProfileMarkdownAutosave(path, markdown, heading);
}

export async function readClipboard() {
  await host.porcelainAllowClipboardRead();
  return navigator.clipboard.readText();
}

export function replaceEditorContent(
  editor: { selector: string },
  text: string,
) {
  return host.porcelainReplaceEditorContent(editor.selector, text);
}
