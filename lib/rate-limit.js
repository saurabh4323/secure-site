const WINDOW_MS = 60 * 1000;
const MAX_REQUESTS = 20;

const buckets = new Map();

function getIp(req) {
  const xf = req.headers.get('x-forwarded-for') || '';
  return xf.split(',')[0].trim() || 'local';
}

export function checkRateLimit(req) {
  const ip = getIp(req);
  const now = Date.now();
  const bucket = buckets.get(ip) || { start: now, count: 0 };
  if (now - bucket.start > WINDOW_MS) {
    bucket.start = now;
    bucket.count = 0;
  }
  bucket.count += 1;
  buckets.set(ip, bucket);
  return bucket.count <= MAX_REQUESTS;
}

export function rateLimitHeaders() {
  return {
    'RateLimit-Policy': `${MAX_REQUESTS};w=${Math.floor(WINDOW_MS / 1000)}`,
  };
}