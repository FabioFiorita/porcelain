import { errorChain } from '@porcelain/kernel/rules';
import { PortInUseError } from './errors/port-in-use-error.ts';

export function describeFailure(error: unknown): string {
  if (error instanceof PortInUseError) return error.message;
  const messages = errorChain(error)
    .map((cause) => cause.message.trim())
    .filter((message) => message !== '');
  const added = messages.filter(
    (message, index) =>
      !messages.slice(0, index).some((shown) => shown.includes(message)),
  );
  return added.length > 0 ? added.join(': ') : 'unknown failure';
}

export function namePortInUse(error: unknown, port: number): unknown {
  return errorChain(error).some(
    (cause) => 'code' in cause && cause.code === 'EADDRINUSE',
  )
    ? new PortInUseError(port, { cause: error })
    : error;
}
