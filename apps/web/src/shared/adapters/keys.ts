import { matchesKeyboardEvent } from '@tanstack/react-hotkeys';
import { Atom } from 'effect/reactivity';
import { TYPING_PAUSE_MS } from '@/config/limits';
import {
  APP_SHORTCUTS,
  MOVING_SHORTCUTS,
  SHORTCUTS,
} from '@/shared/workspace/shortcuts';

type Shortcuts = readonly (typeof SHORTCUTS)[keyof typeof SHORTCUTS][];

const CONTROL_KEYS: ReadonlySet<string> = new Set([
  'Tab',
  'Enter',
  ' ',
  'Escape',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Home',
  'End',
  'PageUp',
  'PageDown',
]);
const EDITING_KEYS: ReadonlySet<string> = new Set([
  'a',
  'c',
  'v',
  'x',
  'y',
  'z',
  'Backspace',
  'Delete',
]);

const TEXT_FIELDS =
  'textarea, select, input:not([type=checkbox], [type=radio], [type=button])';

const isOneOf = (event: KeyboardEvent, shortcuts: Shortcuts) =>
  shortcuts.some((keys) => matchesKeyboardEvent(event, keys));

const commands = (event: KeyboardEvent) =>
  event.ctrlKey || event.metaKey || event.altKey;

function isTextField(target: EventTarget | undefined) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.matches(TEXT_FIELDS))
  );
}

function belongsElsewhere(event: KeyboardEvent) {
  const [target] = event.composedPath();
  if (isTextField(target))
    return (
      !commands(event) ||
      CONTROL_KEYS.has(event.key) ||
      EDITING_KEYS.has(event.key.toLowerCase())
    );
  return (
    target !== document.body && !commands(event) && CONTROL_KEYS.has(event.key)
  );
}

function refuse(event: KeyboardEvent) {
  if (isOneOf(event, Object.values(SHORTCUTS))) event.preventDefault();
  event.stopImmediatePropagation();
}

export function holdKeys(showNext: () => void) {
  const pressed = (event: KeyboardEvent) => {
    if (isOneOf(event, MOVING_SHORTCUTS)) showNext();
    else if (!isOneOf(event, APP_SHORTCUTS) && !belongsElsewhere(event))
      refuse(event);
  };
  window.addEventListener('keydown', pressed, { capture: true });
  return () =>
    window.removeEventListener('keydown', pressed, { capture: true });
}

const ENDS_TYPING =
  '[data-comment-composer] button, form button, [role="dialog"] button';

export const typingGuard = Atom.make((get) => {
  const guard = new AbortController();
  const options = { capture: true, signal: guard.signal };
  let typedAt = -Infinity;
  window.addEventListener(
    'input',
    (event) => {
      if (event instanceof InputEvent) typedAt = event.timeStamp;
    },
    options,
  );
  window.addEventListener(
    'pointerdown',
    ({ target }) => {
      if (target instanceof Element && target.closest(ENDS_TYPING))
        typedAt = -Infinity;
    },
    options,
  );
  window.addEventListener(
    'keydown',
    (event) => {
      const [target] = event.composedPath();
      if (isTextField(target)) {
        if (event.key === 'Escape' || event.key === 'Enter')
          typedAt = -Infinity;
        return;
      }
      if (commands(event) || event.key.length !== 1) return;
      if (event.timeStamp - typedAt > TYPING_PAUSE_MS) return;
      typedAt = event.timeStamp;
      event.stopImmediatePropagation();
    },
    options,
  );
  get.addFinalizer(() => guard.abort());
});
