import crypto from 'crypto';
import { cookies } from 'next/headers';

const CSRF_COOKIE = process.env.NODE_ENV === 'production' ? '__Host-csrf' : 'csrf';

export function generateCsrfToken() {
  return crypto.randomBytes(32).toString('base64url');
}

export async function getCsrfCookie() {
  const store = await cookies();
  return store.get(CSRF_COOKIE)?.value || '';
}

export function setCsrfCookie(res, token) {
  res.cookies.set(CSRF_COOKIE, token, {
    path: '/',
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    httpOnly: false,
  });
}

export async function verifyCsrf(requestToken) {
  const cookieToken = await getCsrfCookie();
  return cookieToken && requestToken && cookieToken === requestToken;
}