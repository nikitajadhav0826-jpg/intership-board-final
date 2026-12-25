# Release steps (Task 4)

## 1. Wire the new pieces into createApp
```js
const { requestId } = require('./request-id');
const { createLogger, requestLogger } = require('./logger');
const { healthRouter } = require('./health');

function createApp(db, options = {}) {
  const logger = options.logger || createLogger({ level: process.env.LOG_LEVEL || 'info' });
  const app = express();
  app.disable('x-powered-by');
  app.use(requestId());                       // first: every later log line can use req.id
  app.use(securityHeaders());
  app.use('/api', healthRouter(db));          // /api/health and /api/ready, before the request logger
  app.use(requestLogger(logger));
  // ... the rest from Tasks 2 and 3; pass `logger` to routers instead of console.log
}
```
Replace every `console.log` in `src/` with the logger. Search: `grep -rn "console\." src/`.

## 2. Configuration
All settings come from environment variables (see `.env.example`). The app must start with only `PORT` set.
Never commit `.env`. On your host, add the variables in its dashboard.

## 3. Deploy
Any Node host works (Render, Railway, Fly.io, a small VPS). Check the host's current free plan before you start.
- Build command: `npm ci`      Start command: `npm start`
- Health check path: `/api/ready`
- SQLite note: many free hosts wipe the disk on every deploy. Either run `npm run seed` on start (fine for a demo),
  attach a persistent disk, or move to a hosted Postgres. Say which you chose and why in the README.

## 4. After every deploy
```
node scripts/smoke-check.mjs https://your-app.example.com
```
Paste the output into the README. If a check fails, roll back to the last good deploy first, then fix.

## 5. Quality passes
Run Lighthouse (Chrome DevTools > Lighthouse) and axe DevTools on the board and the form, at mobile size.
Record before and after numbers in `quality_audit.xlsx`. Fix the top issues, not every warning.
