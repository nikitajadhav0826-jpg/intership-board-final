// Extra checks for Task 4: no personal data in the logs, errors are traced by request id.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/app');
const { createLogger } = require('../src/logger');
const { openDb, seed } = require('../src/db');
const records = require('../data/internships.json').internships;

async function start(t, db, lines) {
  const logger = createLogger({ write: (l) => lines.push(JSON.parse(l)) });
  const server = createApp(db, { logger }).listen(0);
  await new Promise((r) => server.once('listening', r));
  t.after(() => new Promise((r) => server.close(r)));
  return `http://127.0.0.1:${server.address().port}`;
}

test('an application is logged by ids only: no name, email or message anywhere in the logs', async (t) => {
  const db = openDb(':memory:');
  seed(db, records);
  const lines = [];
  const base = await start(t, db, lines);
  const open = records.find((r) => r.applications_open !== false).id;
  const res = await fetch(`${base}/api/internships/${open}/applications`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Asha Patil', email: 'asha.log@example.com', message: 'Hello secret message' }),
  });
  assert.equal(res.status, 201);
  const text = JSON.stringify(lines);
  for (const secret of ['Asha Patil', 'asha.log@example.com', 'Hello secret message']) assert.ok(!text.includes(secret), secret);
  const saved = lines.find((l) => l.msg === 'application saved');
  assert.ok(saved && saved.request_id && saved.internship_id === open);
  const request = lines.find((l) => l.msg === 'request' && l.method === 'POST');
  assert.equal(request.request_id, res.headers.get('x-request-id'));
});

test('health and ready checks are not written to the log', async (t) => {
  const db = openDb(':memory:');
  const lines = [];
  const base = await start(t, db, lines);
  await fetch(`${base}/api/health`);
  await fetch(`${base}/api/ready`);
  assert.equal(lines.length, 0);
});

test('a 4xx answer is logged as warn and carries the same request id as the response', async (t) => {
  const db = openDb(':memory:');
  const lines = [];
  const base = await start(t, db, lines);
  const res = await fetch(`${base}/api/internships/NOPE`);
  assert.equal(res.status, 404);
  const entry = lines.find((l) => l.msg === 'request');
  assert.equal(entry.level, 'warn');
  assert.equal(entry.status, 404);
  assert.equal(entry.request_id, res.headers.get('x-request-id'));
});

test('a broken database makes /api/ready answer 503 and the reason goes to the log, not to the caller', async (t) => {
  const lines = [];
  const logger = createLogger({ write: (l) => lines.push(JSON.parse(l)) });
  const { healthRouter } = require('../src/health');
  const express = require('express');
  const app = express();
  app.use((req, res, next) => { req.log = logger; next(); });
  app.use(healthRouter({ prepare() { throw new Error('disk gone'); } }));
  const server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  t.after(() => new Promise((r) => server.close(r)));
  const res = await fetch(`http://127.0.0.1:${server.address().port}/ready`);
  assert.equal(res.status, 503);
  assert.ok(!(await res.text()).includes('disk gone'));
  assert.ok(lines.some((l) => l.level === 'error' && l.reason === 'disk gone'));
});
