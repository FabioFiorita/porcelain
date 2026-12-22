export type ConversationMessage = {
  readonly speaker: 'developer' | 'brief' | 'agent';
  readonly at: string;
  readonly text: string;
};
