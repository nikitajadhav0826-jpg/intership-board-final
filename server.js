'use strict';
// npm start   (PORT defaults to 4000)
const { createApp } = require('./app');
const { openDb } = require('./db');
const { createLogger } = require('./logger');

const port = Number(process.env.PORT) || 4000;
const logger = createLogger({ level: process.env.LOG_LEVEL || 'info' });
const app = createApp(openDb(), { logger });
const server = app.listen(port, () => logger.info('server started', { port, version: process.env.APP_VERSION || 'dev' }));

// Render sends SIGTERM on every deploy: stop taking new requests, finish the running ones, then exit.
process.on('SIGTERM', () => {
  logger.info('shutting down');
  server.close(() => process.exit(0));
});
