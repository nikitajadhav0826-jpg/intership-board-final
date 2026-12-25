'use strict';
const express = require('express');

/**
 * GET /health -> 200 { status: "ok", data: { uptime_s, version } }        (is the process alive?)
 * GET /ready  -> 200 { status: "ok", data: { db: "ok" } } when SELECT 1 works,
 *                503 { status: "error", error: { code: "NOT_READY", message } } when it throws.
 * Hosts call these paths to decide whether to restart the app or send it traffic.
 * Keep them fast and do not log every call (they run every few seconds).
 */
function healthRouter(db, { version = process.env.APP_VERSION || 'dev' } = {}) {
  const router = express.Router();
  router.get('/health', (req, res) => {
    res.json({ status: 'ok', data: { uptime_s: Math.round(process.uptime()), version } });
  });
  router.get('/ready', (req, res) => {
    try {
      db.prepare('SELECT 1').get();
      res.json({ status: 'ok', data: { db: 'ok' } });
    } catch (error) {
      // The reason goes to the log (through the error handler is not needed here), never to the caller.
      if (req.log) req.log.error('not ready', { reason: error.message, request_id: req.id });
      res.status(503).json({ status: 'error', error: { code: 'NOT_READY', message: 'The service is not ready yet' } });
    }
  });
  return router;
}

module.exports = { healthRouter };
