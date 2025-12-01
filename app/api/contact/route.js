import { NextResponse } from 'next/server';
import { verifyCsrf } from '@/lib/csrf';
import { checkRateLimit, rateLimitHeaders } from '@/lib/rate-limit';
import { corsPreflight, applyCorsHeaders } from '@/lib/cors';

function validatePayload(body) {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Invalid body' };
  const name = String(body.name || '').trim();
  const email = String(body.email || '').trim();
  const message = String(body.message || '').trim();
  if (!name || name.length > 100) return { ok: false, error: 'Invalid name' };
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) return { ok: false, error: 'Invalid email' };
  if (!message || message.length > 2000) return { ok: false, error: 'Invalid message' };
  return { ok: true, data: { name, email, message } };
}

export async function OPTIONS(req) {
  const origin = req.headers.get('origin');
  const preflight = corsPreflight(origin);
  return new NextResponse(preflight.body || null, { status: preflight.status, headers: preflight.headers });
}

export async function POST(req) {
  const origin = req.headers.get('origin');
  const csrf = req.headers.get('x-csrf-token');

  if (!checkRateLimit(req)) {
    const res = NextResponse.json({ error: 'Too many requests' }, { status: 429 });
    const h = rateLimitHeaders();
    Object.entries(h).forEach(([k, v]) => res.headers.set(k, v));
    return res;
  }

  if (!(await verifyCsrf(csrf))) {
    return NextResponse.json({ error: 'Invalid CSRF token' }, { status: 403 });
  }

  let body;
  try {
    body = await req.json();
  } catch (e) {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const v = validatePayload(body);
  if (!v.ok) {
    return NextResponse.json({ error: v.error }, { status: 422 });
  }

  // Simulate processing; Do NOT echo user input back without sanitization
  const res = NextResponse.json({ success: true });
  applyCorsHeaders(res, origin);
  return res;
}