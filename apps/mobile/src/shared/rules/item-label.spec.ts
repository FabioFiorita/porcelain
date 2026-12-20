import { expect, it } from 'vite-plus/test';
import { itemAccessibilityLabel } from './item-label.ts';

it('labels plain rows and respects an explicit announcement', () => {
  expect(
    itemAccessibilityLabel({
      title: 'Development',
      description: 'Remote server',
      hasAdditionalContent: false,
    }),
  ).toBe('Development. Remote server');
  expect(
    itemAccessibilityLabel({
      title: 'Development',
      hasAdditionalContent: false,
    }),
  ).toBe('Development');
  expect(
    itemAccessibilityLabel({
      title: 'Development',
      accessibilityLabel: 'Development. Offline. Connection refused.',
      hasAdditionalContent: true,
    }),
  ).toBe('Development. Offline. Connection refused.');
});

it('names a row that can be busy by its own text, so Android drops busy when it finishes', () => {
  expect(
    itemAccessibilityLabel({
      title: 'Check for updates',
      hasAdditionalContent: true,
      canBeBusy: true,
    }),
  ).toBe('Check for updates');
});
