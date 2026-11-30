import { Option, Schema } from 'effect';
import { Atom } from 'effect/reactivity';

export const projectFolder = Atom.make<string | undefined>(undefined);

const navigatorPosition = Schema.fromJsonString(
  Schema.Struct({ group: Schema.String, offset: Schema.Finite }),
);
const decodePosition = Schema.decodeUnknownOption(navigatorPosition);

export const worktreeNavigatorViewport = Atom.family((environmentId: string) =>
  Atom.make(() => {
    const key = `porcelain.worktree-navigator.${environmentId}`;
    let position: typeof navigatorPosition.Type | undefined;
    try {
      position = Option.getOrUndefined(
        decodePosition(sessionStorage.getItem(key)),
      );
    } catch {
      position = undefined;
    }
    return (viewport: HTMLDivElement | null) => {
      if (!viewport) return;
      if (position && viewport.scrollTop === 0) {
        const group = viewport.querySelector(
          `[data-navigator-group="${CSS.escape(position.group)}"]`,
        );
        if (group) {
          const bounds = group.getBoundingClientRect();
          const offset = position.offset < bounds.height ? position.offset : 0;
          viewport.scrollTop =
            bounds.top - viewport.getBoundingClientRect().top + offset;
        }
      }
      const save = () => {
        if (!viewport.clientHeight || !viewport.firstElementChild) return;
        const top = viewport.getBoundingClientRect().top;
        const group = Array.from(viewport.children).find(
          (child) => child.getBoundingClientRect().bottom > top,
        );
        const id = group?.getAttribute('data-navigator-group');
        position =
          viewport.scrollTop > 0 && group && id
            ? { group: id, offset: top - group.getBoundingClientRect().top }
            : undefined;
        try {
          if (position) sessionStorage.setItem(key, JSON.stringify(position));
          else sessionStorage.removeItem(key);
        } catch {
          return;
        }
      };
      window.addEventListener('pagehide', save);
      return () => {
        window.removeEventListener('pagehide', save);
        save();
      };
    };
  }).pipe(Atom.keepAlive),
);
