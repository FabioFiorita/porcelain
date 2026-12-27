import { Context } from 'effect';

export type AgentCommand = { readonly command: string };
export const AgentCommand = Context.Service<
  '@porcelain/server/AgentCommand',
  AgentCommand
>('@porcelain/server/AgentCommand');
