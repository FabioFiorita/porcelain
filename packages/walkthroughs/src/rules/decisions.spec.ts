import { expect, it } from 'vite-plus/test';
import type { WalkthroughContent } from '../models/guide.ts';
import { isDecisionAllowed } from './decisions.ts';

const step = { summary: '', pictures: [], excerpts: [], files: [] };
const attention = { kind: 'behavior', note: 'Why.' } as const;
const stops: WalkthroughContent['stops'] = [
  { ...step, title: 'Read' },
  { ...step, title: 'Look', attention },
  {
    ...step,
    title: 'Choose',
    attention: {
      ...attention,
      decision: {
        question: 'Which?',
        options: [{ label: 'Show all notes', effect: '', implemented: true }],
      },
    },
  },
];

it('records only a decision the step asks for, with an option it offers or none', () => {
  expect(isDecisionAllowed(stops, 3, 'Show all notes')).toBe(true);
  expect(isDecisionAllowed(stops, 3, undefined)).toBe(true);
  expect(isDecisionAllowed(stops, 3, 'Show some notes')).toBe(false);
  expect(isDecisionAllowed(stops, 2, undefined)).toBe(false);
  expect(isDecisionAllowed(stops, 1, undefined)).toBe(false);
  expect(isDecisionAllowed(stops, 4, undefined)).toBe(false);
});
