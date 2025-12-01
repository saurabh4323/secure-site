# Aegis Shield: Secure Next.js Starter – Project Report

Robust, production-ready Next.js foundation hardened against CSRF, XSS, clickjacking, brute force, and misconfigured CORS. Ships with a modern UI, strict server-side validation, rate limiting, and comprehensive security headers.

---

## 1. Executive Summary

- Purpose: deliver a secure-by-default baseline for Next.js applications.
- Protections:
  - CSRF double-submit token flow (`/api/csrf` + `x-csrf-token` header)
  - Strict CORS allowlist with enforced preflight checks
  - Clickjacking defense via `X-Frame-Options` and CSP `frame-ancestors`
  - XSS mitigation using CSP and safe rendering practices
  - IP-based rate limiting (abuse/brute force)
  - Strong input validation and strict error handling
  - Global headers: CSP, XFO, XCTO, Referrer-Policy, Permissions-Policy, COOP/CORP, HSTS (prod)
- Audience: developers, security reviewers, and operators.

---

## 2. Architecture & Components

### 2.1 Structure

- UI (App Router): `m/app/page.js:41` – Secure contact form
- Layout: `m/app/layout.js:22` – Meta tags aiding security policies
- API routes:
  - CSRF token: `m/app/api/csrf/route.js:4`
  - Contact submission: `m/app/api/contact/route.js:25`
- Security utilities:
  - CSRF: `m/lib/csrf.js:4`
  - Rate limit: `m/lib/rate-limit.js:1`
  - CORS: `m/lib/cors.js:6`
- Global headers & CSP: `m/next.config.mjs:43`

### 2.2 Request Lifecycle

1. Visit `/` and fetch `GET /api/csrf`
2. Server generates token, sets CSRF cookie, returns `{ token }`
3. Submit `POST /api/contact` with header `x-csrf-token`
4. Server:
   - Checks rate limit
   - Verifies CSRF (cookie/header match)
   - Parses JSON and validates
   - Applies CORS headers for allowed origins
5. Returns `200 { success: true }`

---

## 3. Threat Model & Mitigations

### 3.1 CSRF

- Attack: forge state-changing requests via victim’s browser and cookies.
- Defense: double-submit token; header must match cookie (`m/lib/csrf.js:18`). Dev uses `csrf` cookie; prod uses `__Host-csrf` (HTTPS, `Path=/`).
- Outcome: attacker cannot produce a valid header/cookie pair.

### 3.2 XSS

- Attack: inject scripts via user input or unsafe rendering.
- Defense: strict CSP (prod), safe rendering (no `dangerouslySetInnerHTML`), server never echoes raw input.
- Outcome: script injection attempts fail; UI sanitizes usage patterns.

### 3.3 Clickjacking

- Attack: frame the site to trick users into UI redress.
- Defense: `X-Frame-Options: DENY` + `frame-ancestors 'none'` in CSP.
- Outcome: pages cannot be embedded; attack blocked.

### 3.4 SOP & CORS

- Attack: exploit misconfigured CORS to read sensitive cross-origin data.
- Defense: allowlist via `ALLOWED_ORIGINS`; strict preflight with `OPTIONS` returns `403` when disallowed.
- Outcome: only approved origins are permitted.

### 3.5 Brute Force & Abuse

- Attack: flood endpoints; resource exhaustion or guess attacks.
- Defense: IP-based rate limiter with windowed buckets.
- Outcome: abusive clients receive `429`; rate limit policy exposed.

### 3.6 Injection (NoSQL/SQL)

- Attack: craft payloads to manipulate DB queries.
- Defense (current): validation + non-echo responses; no DB layer included. When adding a DB, use parameterized queries or ORM and server-side sanitization.

---

## 4. Security Controls (Implementation)

### 4.1 CSRF Flow

- Issue token: `m/app/api/csrf/route.js:4`
- Cookie read (Next 15+ async): `m/lib/csrf.js:10`
- Verify equality of cookie/header tokens: `m/lib/csrf.js:18`
- Dev cookie: `csrf`; Prod cookie: `__Host-csrf` (requires HTTPS)

### 4.2 Validation

- Name: non-empty, ≤100 chars
- Email: regex check
- Message: non-empty, ≤2000 chars
- Invalid JSON → `400`; malformed fields → `422` (`m/app/api/contact/route.js:40`)

### 4.3 Rate Limiting

- Bucket size: 20 requests/minute default (`m/lib/rate-limit.js:1`)
- Violations return `429` + `RateLimit-Policy`

### 4.4 CORS

- Preflight: `OPTIONS /api/contact` (`m/app/api/contact/route.js:19`)
- Allowlist from `ALLOWED_ORIGINS` (`m/lib/cors.js:6`)
- Success responses set `Access-Control-Allow-Origin` (`m/lib/cors.js:37`)

### 4.5 Headers & Policies

- Global via `m/next.config.mjs:43`:
  - CSP (dev/prod variants)
  - X-Frame-Options, X-Content-Type-Options
  - Referrer-Policy, Permissions-Policy
  - COOP/CORP, HSTS (prod)

---

## 5. UI/UX Overview

- Page: `m/app/page.js:41`
- Features:
  - Modern card with gradient background
  - Security badges (CSRF, CSP, Rate limit)
  - Accessible status messages (ARIA live region)
  - Disabled submit until CSRF token is loaded
  - Loading state during submission

---

## 6. Configuration

- `ALLOWED_ORIGINS`: comma-separated origins (e.g., `http://localhost:3000,https://yourdomain.com`)
- `NODE_ENV`: dev vs production behavior
- Prod requires HTTPS for `__Host-` cookies and enables HSTS

---

## 7. Setup & Run

```bash
cd m
npm install
$env:ALLOWED_ORIGINS="http://localhost:3000,https://yourdomain.com"
npm run dev
```

Open `http://localhost:3000`.

---

## 8. Verification & Testing

### 8.1 Manual

- Headers: `curl -I http://localhost:3000/` → check CSP/XFO/XCTO/etc.
- CSRF:
  - Missing/incorrect header → `403`
  - Correct header+cookie → `200`
- CORS:
  - Disallowed origin preflight → `403`
  - Allowed origin → `204` + ACAO on success
- Rate limit: send >20 requests/min → `429`
- Validation: bad email/oversized message → `422`; invalid JSON → `400`

### 8.2 Curl Examples

```bash
# Get CSRF token
curl -i http://localhost:3000/api/csrf

# Dev cookie name usage
token=<paste_token>
curl -i \
  -H "Content-Type: application/json" \
  -H "x-csrf-token: $token" \
  --cookie "csrf=$token; Path=/" \
  -d '{"name":"Alice","email":"a@b.com","message":"Hi"}' \
  http://localhost:3000/api/contact

# Wrong token → 403
curl -i -H "Content-Type: application/json" -H "x-csrf-token: wrong" -d '{"name":"A","email":"a@b.com","message":"Hi"}' http://localhost:3000/api/contact

# Disallowed origin preflight → 403
curl -i -X OPTIONS -H "Origin: http://evil.example" http://localhost:3000/api/contact
```

### 8.3 Automated

- OWASP ZAP baseline scan
- Mozilla Observatory / securityheaders.com
- Lighthouse (DevTools)

---

## 9. Operations & Maintenance

- Monitoring: track 429s (rate limit) and 403s (CORS/CSRF)
- Incident response: tighten `ALLOWED_ORIGINS`, lower quotas, add blocklists
- Logging: add request IDs, origin, and IP in routes for audits

---

## 10. Extensibility & Future Roadmap

- Persistent rate limiting with Redis for horizontal scaling
- Database layer with parameterized queries / ORM and output sanitization
- CSP nonces and eliminating inline styles/scripts in prod
- Authentication and session hardening (SameSite/HttpOnly/Secure, CSRF on state changes)
- Service worker with cautious scope and matching CSP

---

## 11. Limitations

- In-memory limiter is per-process; use external store for multi-instance
- Dev CSP is relaxed; production CSP is strict
- No DB layer; injection protections rely on future ORM/parameterization

---

## 12. Version Notes (Next.js)

- Dynamic APIs like `cookies()` and `headers()` are asynchronous in Next 15+
- Code uses `await cookies()` in server contexts; ensure new routes follow this pattern

---

## 13. File Map & References

- UI: `m/app/page.js:41`
- Layout: `m/app/layout.js:22`
- CSRF API: `m/app/api/csrf/route.js:4`
- Contact API: `m/app/api/contact/route.js:25`
- CSRF utils: `m/lib/csrf.js:4`
- Rate limit: `m/lib/rate-limit.js:1`
- CORS utils: `m/lib/cors.js:6`
- Global security headers: `m/next.config.mjs:43`

---

## 14. Conclusion

Aegis Shield provides a secure foundation for Next.js apps. It codifies industry-standard defenses for CSRF, XSS, clickjacking, CORS, and abuse mitigation while remaining simple and extensible. Adopt persistent stores and CSP nonces to further harden in production environments.
