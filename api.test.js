// npm test   (node --test; starts the app on a random port with a fresh in-memory database for each test)
const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/app');
const { openDb, seed } = require('../src/db');
const records = require('../data/internships.json').internships;

let server;
let base;

test.beforeEach(async () => {
  const db = openDb(':memory:');
  seed(db, records);
  server = createApp(db).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.afterEach(() => new Promise((resolve) => server.close(resolve)));

const get = (path) => fetch(base + path);
const send = (method, path, body) => fetch(base + path, {
  method, headers: { 'content-type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body),
});
const NEW = {
  id: 'INT-301', title: 'Mobile Developer Intern', domain: 'Full Stack Development', mode: 'Remote', location: 'India',
  skills: ['Flutter', 'Dart'], openings: 2, duration_weeks: 8, apply_by: '2027-02-15', applications_open: true,
};

test('list uses the envelope and the default page size', async () => {
  const res = await get('/api/internships');
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.status, 'ok');
  assert.equal(body.data.length, 10);
  assert.deepEqual(body.pagination, { page: 1, pageSize: 10, total: 24, totalPages: 3 });
  assert.ok(Array.isArray(body.data[0].skills), 'skills come back as an array');
  assert.equal(typeof body.data[0].applications_open, 'boolean');
});

test('last page and ordering by id', async () => {
  const body = await (await get('/api/internships?page=3')).json();
  assert.equal(body.data.length, 4);
  assert.equal(body.data.at(-1).id, 'INT-124');
});

test('filters: domain, mode and q', async () => {
  let body = await (await get('/api/internships?domain=' + encodeURIComponent('Data Analytics'))).json();
  assert.equal(body.pagination.total, 3);
  body = await (await get('/api/internships?mode=Remote&pageSize=50')).json();
  assert.equal(body.pagination.total, 12);
  body = await (await get('/api/internships?q=sql&pageSize=50')).json();
  assert.deepEqual(body.data.map((i) => i.id), ["INT-102", "INT-104", "INT-107", "INT-114", "INT-118", "INT-120"]);
});

test('bad page numbers are 400', async () => {
  for (const q of ['page=0', 'page=abc', 'pageSize=0', 'pageSize=51', 'page=1.5']) {
    const res = await get('/api/internships?' + q);
    assert.equal(res.status, 400, q);
    assert.equal((await res.json()).error.code, 'VALIDATION_ERROR');
  }
});

test('detail and 404', async () => {
  const res = await get('/api/internships/INT-101');
  assert.equal(res.status, 200);
  assert.equal((await res.json()).data.title, 'Frontend Intern');
  const missing = await get('/api/internships/INT-999');
  assert.equal(missing.status, 404);
  assert.deepEqual(Object.keys(await missing.json()), ['status', 'error']);
});

test('create returns 201 with a Location header', async () => {
  const res = await send('POST', '/api/internships', NEW);
  assert.equal(res.status, 201);
  assert.equal(res.headers.get('location'), '/api/internships/INT-301');
  assert.equal((await (await get('/api/internships/INT-301')).json()).data.title, NEW.title);
});

test('create rejects bad input with details per field', async () => {
  const res = await send('POST', '/api/internships', { ...NEW, title: 'x', mode: 'Moon', openings: 0, apply_by: '2027-02-30', skills: [] });
  assert.equal(res.status, 400);
  const fields = (await res.json()).error.details.map((d) => d.field).sort();
  assert.deepEqual(fields, ['apply_by', 'mode', 'openings', 'skills', 'title']);
});

test('create rejects missing and unknown fields', async () => {
  const { title, ...noTitle } = NEW;
  let res = await send('POST', '/api/internships', noTitle);
  assert.equal(res.status, 400);
  res = await send('POST', '/api/internships', { ...NEW, is_admin: true });
  assert.equal(res.status, 400);
});

test('duplicate id is 409', async () => {
  const res = await send('POST', '/api/internships', { ...NEW, id: 'INT-101' });
  assert.equal(res.status, 409);
});

test('patch changes only what was sent', async () => {
  const res = await send('PATCH', '/api/internships/INT-102', { openings: 5 });
  assert.equal(res.status, 200);
  const item = (await res.json()).data;
  assert.equal(item.openings, 5);
  assert.equal(item.title, 'API Engineering Intern');
});

test('patch validates, refuses id changes and 404s', async () => {
  assert.equal((await send('PATCH', '/api/internships/INT-102', { openings: -1 })).status, 400);
  assert.equal((await send('PATCH', '/api/internships/INT-102', { id: 'INT-900' })).status, 400);
  assert.equal((await send('PATCH', '/api/internships/INT-999', { openings: 2 })).status, 404);
});

test('delete is 204, then 404', async () => {
  assert.equal((await fetch(base + '/api/internships/INT-103', { method: 'DELETE' })).status, 204);
  assert.equal((await get('/api/internships/INT-103')).status, 404);
  assert.equal((await fetch(base + '/api/internships/INT-103', { method: 'DELETE' })).status, 404);
});

test('broken JSON and unknown routes keep the error envelope', async () => {
  const res = await send('POST', '/api/internships', '{"id": ');
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error.code, 'BAD_JSON');
  const nope = await get('/api/nothing-here');
  assert.equal(nope.status, 404);
  assert.equal((await nope.json()).status, 'error');
});
