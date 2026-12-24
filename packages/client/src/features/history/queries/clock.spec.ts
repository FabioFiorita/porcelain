import { expect, it } from 'vite-plus/test';
import { createAtomClock } from '../../../../spec/kit/atom-clock.ts';
import { relativeTime } from '../rules/index.ts';
import { minuteClock } from './clock.ts';

it('ages what is on screen, and starts from the present when it is shown again', async () => {
  const clock = createAtomClock();
  const { registry } = clock;
  try {
    const written = new Date(registry.get(minuteClock)).toISOString();
    const age = () => relativeTime(written, registry.get(minuteClock));
    const hide = registry.mount(minuteClock);
    expect(age()).toBe('just now');
    await clock.advance(3 * 60_000);
    expect(age()).toBe('3m ago');
    hide();
    await clock.advance(60 * 60_000);
    registry.mount(minuteClock);
    expect(age()).toBe('1h ago');
  } finally {
    clock.dispose();
  }
});
