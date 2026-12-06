import type { Environment } from './share.ts';

export function environmentNameForm(
  environment: Environment,
  draft: string | null,
) {
  const value = draft ?? (environment.custom ? environment.name : '');
  const name = value.trim();
  return {
    value,
    placeholder: environment.custom ? 'Host name' : environment.name,
    unchanged: environment.custom ? name === environment.name : name === '',
    saved: name === '' ? null : name,
  };
}
