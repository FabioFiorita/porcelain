import { describe, expect, it } from 'vite-plus/test';
import { describeFailure, namePortInUse } from './startup-failure.ts';

describe('describeFailure', () => {
  it('keeps every reason under the outer error, once each', () => {
    const root = new Error('table devices already exists');
    const statement = new Error('Failed to execute statement', { cause: root });
    const repeated = new Error('Failed to execute statement', {
      cause: statement,
    });
    expect(describeFailure(repeated)).toBe(
      'Failed to execute statement: table devices already exists',
    );
  });

  it('ends on an error that is its own cause', () => {
    const error = new Error('looped');
    error.cause = error;
    expect(describeFailure(error)).toBe('looped');
  });
});

describe('namePortInUse', () => {
  it('names the port when the listener found it taken, and leaves other failures alone', () => {
    const taken = new Error('ServeError', {
      cause: Object.assign(new Error('listen EADDRINUSE'), {
        code: 'EADDRINUSE',
      }),
    });
    const named = namePortInUse(taken, 3000);
    expect(named).toMatchObject({ cause: taken });
    expect(describeFailure(named)).toMatch(
      /^Port 3000 is already in use.*--port\.$/,
    );
    const refused = new Error('listen EACCES');
    expect(namePortInUse(refused, 80)).toBe(refused);
  });
});
