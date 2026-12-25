'use strict';
const path = require('node:path');
const express = require('express');
const compression = require('compression');
const { validateInternship } = require('./validate');
const { toRow, COLUMNS } = require('./db');
const { securityHeaders } = require('./security');
const { applicationsRouter } = require('./applications');
const { requestId } = require('./request-id');
const { createLogger, requestLogger } = require('./logger');
const { healthRouter } = require('./health');
const { ok, fail } = require('./app-helpers');

const PAGE_SIZE_DEFAULT = 10;
const PAGE_SIZE_MAX = 50;

/** Database row -> API object (skills back to an array, 0/1 back to true/false). */
function toApi(row) {
  return { ...row, skills: JSON.parse(row.skills), applications_open: row.applications_open === 1 };
}

function createApp(db, options = {}) {
  const logger = options.logger || createLogger({ level: process.env.LOG_LEVEL || 'info' });
  const app = express();
  app.disable('x-powered-by');
  // Behind one proxy (Render) every request seems to come from the proxy. Telling Express how many
  // proxies to trust makes req.ip the real visitor, so one person cannot use up everyone's rate limit.
  const proxies = process.env.TRUST_PROXY ? Number(process.env.TRUST_PROXY) : (process.env.RENDER ? 1 : 0);
  if (proxies > 0) app.set('trust proxy', proxies);
  app.use(requestId()); // first: every later log line can use req.id
  app.use(securityHeaders()); // so every answer gets the headers
  app.use((req, res, next) => { req.log = logger; next(); });
  // /api/health and /api/ready sit before the request logger: hosts call them every few seconds.
  app.use('/api', healthRouter(db));
  app.use(requestLogger(logger));
  app.use(compression()); // gzip text answers: smaller pages on slow phones
  app.use(express.json({ limit: '20kb' }));
  app.use(express.static(path.join(__dirname, '..', 'public')));
  app.use(applicationsRouter(db, { limit: options.applyLimit, logger }));

  const WHOLE = /^\d+$/;
  const findOne = (id) => db.prepare('SELECT * FROM internships WHERE id = ?').get(id);
  const notFound = (res, id) => fail(res, 404, 'NOT_FOUND', `No internship with id ${id}`);
  // Escape % and _ so a search for "100%" is a plain text search, not a wildcard.
  const like = (text) => `%${text.replace(/[\\%_]/g, '\\$&')}%`;

  // GET /api/internships?q=&domain=&mode=&page=1&pageSize=10
  app.get('/api/internships', (req, res) => {
    const { q, domain, mode } = req.query;
    const rawPage = req.query.page ?? '1';
    const rawSize = req.query.pageSize ?? String(PAGE_SIZE_DEFAULT);
    const details = [];
    if (typeof rawPage !== 'string' || !WHOLE.test(rawPage) || Number(rawPage) < 1) {
      details.push({ field: 'page', message: 'A whole number, 1 or more' });
    }
    if (typeof rawSize !== 'string' || !WHOLE.test(rawSize) || Number(rawSize) < 1 || Number(rawSize) > PAGE_SIZE_MAX) {
      details.push({ field: 'pageSize', message: `A whole number from 1 to ${PAGE_SIZE_MAX}` });
    }
    for (const [name, value] of [['q', q], ['domain', domain], ['mode', mode]]) {
      if (value !== undefined && typeof value !== 'string') details.push({ field: name, message: 'Send one text value' });
    }
    if (details.length) return fail(res, 400, 'VALIDATION_ERROR', 'Some query parameters are not valid', details);

    const page = Number(rawPage);
    const pageSize = Number(rawSize);
    const where = [];
    const params = [];
    if (q && q.trim()) {
      where.push("(title LIKE ? ESCAPE '\\' OR skills LIKE ? ESCAPE '\\')");
      params.push(like(q.trim()), like(q.trim()));
    }
    if (domain) { where.push('domain = ?'); params.push(domain); }
    if (mode) { where.push('mode = ?'); params.push(mode); }
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const total = db.prepare(`SELECT COUNT(*) AS n FROM internships ${clause}`).get(...params).n;
    const rows = db.prepare(`SELECT * FROM internships ${clause} ORDER BY id LIMIT ? OFFSET ?`)
      .all(...params, pageSize, (page - 1) * pageSize);
    return ok(res, rows.map(toApi), { pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } });
  });

  app.get('/api/internships/:id', (req, res) => {
    const row = findOne(req.params.id);
    return row ? ok(res, toApi(row)) : notFound(res, req.params.id);
  });

  app.post('/api/internships', (req, res) => {
    const errors = validateInternship(req.body);
    if (errors.length) return fail(res, 400, 'VALIDATION_ERROR', 'Some fields are not valid', errors);
    if (findOne(req.body.id)) return fail(res, 409, 'CONFLICT', `An internship with id ${req.body.id} already exists`);
    db.prepare(`INSERT INTO internships (${COLUMNS.join(', ')}) VALUES (${COLUMNS.map(() => '?').join(', ')})`)
      .run(...toRow(req.body));
    res.location(`/api/internships/${req.body.id}`);
    return ok(res, toApi(findOne(req.body.id)), {}, 201);
  });

  app.patch('/api/internships/:id', (req, res) => {
    const row = findOne(req.params.id);
    if (!row) return notFound(res, req.params.id);
    const errors = validateInternship(req.body, { partial: true });
    if (errors.length) return fail(res, 400, 'VALIDATION_ERROR', 'Some fields are not valid', errors);
    const merged = { ...toApi(row), ...req.body };
    const cols = COLUMNS.filter((c) => c !== 'id');
    const values = toRow(merged);
    db.prepare(`UPDATE internships SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`)
      .run(...cols.map((c) => values[COLUMNS.indexOf(c)]), req.params.id);
    return ok(res, toApi(findOne(req.params.id)));
  });

  app.delete('/api/internships/:id', (req, res) => {
    const result = db.prepare('DELETE FROM internships WHERE id = ?').run(req.params.id);
    if (result.changes === 0) return notFound(res, req.params.id);
    return res.status(204).end();
  });

  // Unknown routes and unexpected errors keep the same JSON shape.
  app.use((req, res) => fail(res, 404, 'NOT_FOUND', 'No such route'));
  app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
    if (err.type === 'entity.parse.failed') return fail(res, 400, 'BAD_JSON', 'The request body is not valid JSON');
    if (err.type === 'entity.too.large') return fail(res, 413, 'TOO_LARGE', 'The request body is too large');
    logger.error('unexpected error', { error: err.message, request_id: req.id });
    return fail(res, 500, 'SERVER_ERROR', 'Something went wrong');
  });
  return app;
}

module.exports = { createApp, ok, fail, toApi, PAGE_SIZE_DEFAULT, PAGE_SIZE_MAX, COLUMNS, toRow };
