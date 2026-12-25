'use strict';
// JSON-lines logger with redaction. One line per event, easy to search on any host.
const SENSITIVE = /pass(word)?|token|secret|authori[sz]ation|cookie|e-?mail|phone|api[-_]?key|name$|message$/i;

/**
 * Return a copy of value where every key that matches SENSITIVE (at any depth) is replaced by '[redacted]'.
 * Arrays and nested objects are walked. Strings, numbers and null pass through. The input is not changed.
 */
function redact(value, seen = new WeakSet()) {
  if (value === null || typeof value !== 'object') return value;
  if (seen.has(value)) return '[circular]'; // a loop in the data must not crash the logger
  seen.add(value);
  if (Array.isArray(value)) return value.map((item) => redact(item, seen));
  const copy = {};
  for (const [key, inner] of Object.entries(value)) {
    copy[key] = SENSITIVE.test(key) ? '[redacted]' : redact(inner, seen);
  }
  return copy;
}

/**
 * createLogger({ write, level }) -> { debug, info, warn, error }
 * Each call write()s one JSON string: { time, level, msg, ...redact(fields) }
 * Levels below `level` are skipped (debug < info < warn < error).
 */
function createLogger({ write = (line) => process.stdout.write(line + '\n'), level = 'info', now = () => new Date().toISOString() } = {}) {
  const order = ['debug', 'info', 'warn', 'error'];
  const log = (lvl) => (msg, fields = {}) => {
    if (order.indexOf(lvl) < order.indexOf(level)) return;
    write(JSON.stringify({ time: now(), level: lvl, msg, ...redact(fields) }));
  };
  return { debug: log('debug'), info: log('info'), warn: log('warn'), error: log('error') };
}

/**
 * Express middleware: one line per request when the response finishes:
 * { msg: 'request', method, path, status, duration_ms, request_id }
 * Use req.path (no query string: queries can hold emails or search terms).
 */
function requestLogger(logger) {
  return function (req, res, next) {
    const started = process.hrtime.bigint();
    res.on('finish', () => {
      const duration = Math.round((Number(process.hrtime.bigint() - started) / 1e6) * 10) / 10;
      // req.path is relative to where a router is mounted, so use originalUrl without its query string.
      const path = req.originalUrl.split('?')[0];
      const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
      logger[level]('request', {
        method: req.method, path, status: res.statusCode, duration_ms: duration, request_id: req.id,
      });
    });
    next();
  };
}

module.exports = { redact, createLogger, requestLogger, SENSITIVE };
