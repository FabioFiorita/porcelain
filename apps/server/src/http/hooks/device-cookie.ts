import type { RequestContext } from '../request-context.ts';

const SHARED_COOKIE_NAME = 'porcelain_device';
const ATTRIBUTES = 'Path=/api; HttpOnly; SameSite=Strict';

export function deviceCookieName(environmentId: string | undefined): string {
  return environmentId === undefined
    ? SHARED_COOKIE_NAME
    : `${SHARED_COOKIE_NAME}_${environmentId}`;
}

function cookieValues(
  context: RequestContext['Service'],
  name: string,
): string[] {
  return (context.request.headers.cookie ?? '')
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part.startsWith(`${name}=`))
    .map((part) => part.slice(name.length + 1));
}

export function deviceCookie(
  context: RequestContext['Service'],
): string | null {
  const own = cookieValues(context, context.deviceCookieName);
  const cookies =
    own.length > 0 ? own : cookieValues(context, SHARED_COOKIE_NAME);
  return cookies.length === 1 ? (cookies[0] ?? null) : null;
}

export function setDeviceCookie(
  context: RequestContext['Service'],
  credential: string,
  secure: boolean,
  maxAgeSeconds: number,
) {
  const cookie = `${context.deviceCookieName}=${credential}; ${ATTRIBUTES}; Max-Age=${maxAgeSeconds}${secure ? '; Secure' : ''}`;
  const carriedOver =
    context.deviceCookieName !== SHARED_COOKIE_NAME &&
    cookieValues(context, SHARED_COOKIE_NAME).includes(credential);
  context.response.setHeader(
    'Set-Cookie',
    carriedOver ? [cookie, expired(SHARED_COOKIE_NAME)] : [cookie],
  );
}

export function clearDeviceCookie(context: RequestContext['Service']) {
  context.response.setHeader(
    'Set-Cookie',
    [...new Set([context.deviceCookieName, SHARED_COOKIE_NAME])].map(expired),
  );
}

function expired(name: string): string {
  return `${name}=; ${ATTRIBUTES}; Max-Age=0`;
}
