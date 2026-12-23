import { errorChain } from '@porcelain/kernel/rules';

const SQLITE_CORRUPT = 11;
const SQLITE_NOTADB = 26;

export function reportsDamage(error: unknown): boolean {
  return errorChain(error).some((cause) => {
    if (!('errcode' in cause) || typeof cause.errcode !== 'number')
      return false;
    const code = cause.errcode & 0xff;
    return code === SQLITE_CORRUPT || code === SQLITE_NOTADB;
  });
}
