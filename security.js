'use strict';
// Small, readable security middleware. You may use helmet and express-rate-limit instead,
// as long as the tests still pass and you can explain each header.

/**
 * Fixed-window rate limit per client IP.
 * options: { windowMs, max, now = Date.now }
 * Over the limit: 429 with a Retry-After header (seconds) and the error envelope, code RATE_LIMITED.
 */
function rateLimit({ windowMs, max, now = Date.now }) {
  const hits = new Map(); // ip -> { count, resetAt }
  let nextSweep = now() + windowMs;
  return function limiter(req, res, next) {
    const time = now();
    // Sweep old entries once per window so the Map cannot grow forever.
    if (time >= nextSweep) {
      for (const [ip, entry] of hits) if (entry.resetAt <= time) hits.delete(ip);
      nextSweep = time + windowMs;
    }
    const ip = req.ip || 'unknown';
    let entry = hits.get(ip);
    if (!entry || entry.resetAt <= time) {
      entry = { count: 0, resetAt: time + windowMs };
      hits.set(ip, entry);
    }
    entry.count += 1;
    if (entry.count > max) {
      const retryAfter = Math.max(1, Math.ceil((entry.resetAt - time) / 1000));
      res.set('Retry-After', String(retryAfter));
      return res.status(429).json({
        status: 'error',
        error: { code: 'RATE_LIMITED', message: `Too many applications. Try again in ${retryAfter} seconds.` },
      });
    }
    return next();
  };
}

/** Security headers for every response. */
function securityHeaders() {
  return function headers(req, res, next) {
    // Only load things from our own origin; no plugins; no framing by other sites; forms post only to us.
    res.set('Content-Security-Policy',
      "default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'");
    res.set('X-Content-Type-Options', 'nosniff'); // the browser must not guess file types
    res.set('Referrer-Policy', 'no-referrer'); // do not leak page addresses to other sites
    res.set('X-Frame-Options', 'DENY'); // same as frame-ancestors, for older browsers
    res.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()'); // features we never use
    next();
  };
}

module.exports = { rateLimit, securityHeaders };
