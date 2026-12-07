import test from 'node:test';
import assert from 'node:assert/strict';
import { handleOfficeRequest, handleMcpRequest } from '../lib/office-service.mjs';
import { createInitialState, makeTask } from '../public/office/domain.js';

const ORIGIN = 'https://office.example.test';
const clone = value => JSON.parse(JSON.stringify(value));

// In-memory D1 double. Its compare-and-swap run is atomic like a single SQL UPDATE.
class FakeD1 {
  rows = new Map();
  reads = 0;
  writes = 0;

  prepare(sql) {
    const normalized = sql.replace(/\s+/g, ' ').trim().toLowerCase();
    const db = this;
    return {
      bind(...args) {
        return {
          async first() {
            assert.match(normalized, /^select /, 'Only a SELECT may read through first().');
            assert.match(normalized, /where user_id\s*=\s*\?/);
            db.reads++;
            const row = db.rows.get(args[0]);
            return row ? clone(row) : null;
          },
          async run() {
            db.writes++;
            if (/^insert /.test(normalized)) {
              const [userId, stateJson, updatedAt] = args;
              assert.match(normalized, /on conflict.*do nothing/);
              if (db.rows.has(userId)) return { success: true, meta: { changes: 0 } };
              db.rows.set(userId, { user_id: userId, state_json: stateJson, revision: 1, updated_at: updatedAt });
              return { success: true, meta: { changes: 1 } };
            }
            if (/^update /.test(normalized)) {
              const [stateJson, updatedAt, userId, expectedRevision] = args;
              assert.match(normalized, /where user_id\s*=\s*\? and revision\s*=\s*\?/);
              const row = db.rows.get(userId);
              if (!row || row.revision !== expectedRevision) return { success: true, meta: { changes: 0 } };
              db.rows.set(userId, { ...row, state_json: stateJson, revision: row.revision + 1, updated_at: updatedAt });
              return { success: true, meta: { changes: 1 } };
            }
            throw new Error(`Unexpected SQL in test: ${normalized}`);
          }
        };
      }
    };
  }
}

function emptyState() {
  return { ...createInitialState(), tasks: [], records: [], activity: [] };
}

function request(path = '/api/office', options = {}) {
  const { method = 'GET', user = 'owner-a', data, body, origin = ORIGIN, contentType = 'application/json' } = options;
  const headers = {};
  if (user != null) headers['oai-authenticated-user-id'] = user;
  if (method !== 'GET') {
    if (origin != null) headers.Origin = origin;
    if (contentType != null) headers['Content-Type'] = contentType;
  }
  return new Request(`${ORIGIN}${path}`, {
    method, headers,
    ...(method === 'GET' ? {} : { body: body ?? JSON.stringify(data ?? {}) })
  });
}

async function api(db, path = '/api/office', options = {}) {
  const response = await handleOfficeRequest(request(path, options), db);
  const data = await response.json();
  assert.match(response.headers.get('cache-control') ?? '', /no-store/);
  return { response, data };
}

async function bootstrap(db, state = emptyState(), user = 'owner-a') {
  const result = await api(db, '/api/office/bootstrap', { method: 'POST', user, data: { state } });
  assert.ok(result.response.ok, JSON.stringify(result.data));
  return result.data;
}

async function rpc(db, method, params = {}, user = 'owner-a') {
  const response = await handleMcpRequest(request('/mcp', { method: 'POST', user, data: { jsonrpc: '2.0', id: 7, method, params } }), db);
  const json = await response.json();
  return { response, json };
}

async function tool(db, name, args = {}, user = 'owner-a') {
  const call = await rpc(db, 'tools/call', { name, arguments: args }, user);
  const result = call.json.result;
  const payload = result?.structuredContent ?? (result?.content?.[0]?.text ? JSON.parse(result.content[0].text) : null);
  return { ...call, result, payload };
}

function assertToolSuccess(call) {
  assert.equal(call.response.status, 200, JSON.stringify(call.json));
  assert.ok(call.result, JSON.stringify(call.json));
  assert.notEqual(call.result.isError, true, JSON.stringify(call.payload));
  assert.ok(call.payload && typeof call.payload === 'object');
}

test('API rejects callers without platform identity before touching the database', async () => {
  const db = new FakeD1();
  for (const [path, method] of [['/api/office', 'GET'], ['/api/office', 'PUT'], ['/api/office/bootstrap', 'POST']]) {
    const { response, data } = await api(db, path, { method, user: null, data: { state: emptyState(), expectedRevision: 0 } });
    assert.equal(response.status, 401);
    assert.ok(data.error?.code);
  }
  assert.equal(db.reads, 0);
  assert.equal(db.writes, 0);
});

test('first authenticated read returns uninitialized state and never seeds samples', async () => {
  const db = new FakeD1();
  const { response, data } = await api(db);
  assert.equal(response.status, 200);
  assert.deepEqual(data, { initialized: false, revision: 0, state: null });
  assert.equal(db.rows.size, 0);
  assert.equal(db.writes, 0);
});

test('bootstrap imports existing local work once and preserves it on a conflicting import', async () => {
  const db = new FakeD1();
  const state = emptyState();
  state.tasks.push(makeTask({ title: 'Laporan keuangan bulanan', assignee: 'ayu' }));
  const imported = await bootstrap(db, state);
  assert.equal(imported.initialized, true);
  assert.equal(imported.revision, 1);
  assert.deepEqual(imported.state, state);
  const conflict = await api(db, '/api/office/bootstrap', { method: 'POST', data: { state: emptyState() } });
  assert.equal(conflict.response.status, 409);
  assert.equal(conflict.data.revision, 1);
  assert.deepEqual(conflict.data.state, state);
  assert.ok(conflict.data.error?.code);
  assert.deepEqual((await api(db)).data.state, state);
});

test('browser mutation requires matching Origin and application/json content type', async () => {
  const db = new FakeD1();
  for (const origin of [null, 'null', 'https://other.example.test', `${ORIGIN}.attacker.test`]) {
    const denied = await api(db, '/api/office/bootstrap', { method: 'POST', origin, data: { state: emptyState() } });
    assert.equal(denied.response.status, 403);
  }
  for (const contentType of [null, 'text/plain', 'application/x-www-form-urlencoded']) {
    const denied = await api(db, '/api/office/bootstrap', { method: 'POST', contentType, data: { state: emptyState() } });
    assert.equal(denied.response.status, 415);
  }
  assert.equal(db.writes, 0);
  const allowed = await api(db, '/api/office/bootstrap', { method: 'POST', contentType: 'application/json; charset=utf-8', data: { state: emptyState() } });
  assert.ok(allowed.response.ok);
});

test('CAS updates reject stale revisions and cannot silently overwrite concurrent work', async () => {
  const db = new FakeD1();
  const original = emptyState();
  await bootstrap(db, original);
  const changed = { ...original, tasks: [makeTask({ title: 'Tugas baru' })] };
  const stale = await api(db, '/api/office', { method: 'PUT', data: { state: changed, expectedRevision: 0 } });
  assert.equal(stale.response.status, 409);
  assert.equal(stale.data.revision, 1);
  assert.deepEqual(stale.data.state, original);
  const accepted = await api(db, '/api/office', { method: 'PUT', data: { state: changed, expectedRevision: 1 } });
  assert.equal(accepted.response.status, 200);
  assert.equal(accepted.data.revision, 2);
  const second = { ...changed, tasks: [...changed.tasks, makeTask({ title: 'Perubahan serentak' })] };
  const simultaneous = await Promise.all([
    api(db, '/api/office', { method: 'PUT', data: { state: original, expectedRevision: 2 } }),
    api(db, '/api/office', { method: 'PUT', data: { state: second, expectedRevision: 2 } })
  ]);
  assert.deepEqual(simultaneous.map(item => item.response.status).sort(), [200, 409]);
  assert.equal((await api(db)).data.revision, 3);
});

test('every read/write is scoped to the platform user, ignoring body identity fields', async () => {
  const db = new FakeD1();
  const a = { ...emptyState(), tasks: [makeTask({ title: 'Tugas pengguna A' })] };
  const b = { ...emptyState(), tasks: [makeTask({ title: 'Tugas pengguna B' })] };
  await bootstrap(db, a, 'owner-a');
  await bootstrap(db, b, 'owner-b');
  const update = await api(db, '/api/office?user_id=owner-b', {
    method: 'PUT', user: 'owner-a', data: { state: emptyState(), expectedRevision: 1, user_id: 'owner-b' }
  });
  assert.ok(update.response.ok);
  assert.deepEqual((await api(db, '/api/office', { user: 'owner-b' })).data.state, b);
  assert.equal((await api(db, '/api/office', { user: 'owner-c' })).data.initialized, false);
  const hidden = await tool(db, 'office_get_task', { task_id: b.tasks[0].id }, 'owner-a');
  assert.equal(hidden.result?.isError, true);
  assert.equal(JSON.stringify(hidden.payload).includes('Tugas pengguna B'), false);
});

test('invalid, malformed, and oversized payloads cannot change stored work', async () => {
  const db = new FakeD1();
  await bootstrap(db);
  const writesBefore = db.writes;
  const invalidStates = [
    { ...emptyState(), schemaVersion: 2 },
    { ...emptyState(), tasks: [{ ...makeTask({ title: 'Tugas' }), status: 'review', output: '' }] },
    { ...emptyState(), tasks: [{ ...makeTask({ title: 'Tugas' }), dueDate: '2026-02-30' }] }
  ];
  for (const state of invalidStates) {
    const result = await api(db, '/api/office', { method: 'PUT', data: { state, expectedRevision: 1 } });
    assert.equal(result.response.status, 400);
    assert.ok(result.data.error?.message);
  }
  for (const expectedRevision of [undefined, -1, 1.5, '1']) {
    const result = await api(db, '/api/office', { method: 'PUT', data: { state: emptyState(), expectedRevision } });
    assert.equal(result.response.status, 400);
  }
  const malformed = await api(db, '/api/office', { method: 'PUT', body: '{not-json' });
  assert.equal(malformed.response.status, 400);
  const oversized = await api(db, '/api/office', { method: 'PUT', body: JSON.stringify({ padding: 'x'.repeat(2_200_000) }) });
  assert.equal(oversized.response.status, 413);
  assert.equal(db.writes, writesBefore);
  assert.equal((await api(db)).data.revision, 1);
});

test('MCP discovery is stateless and contains no account records; tool calls require identity', async () => {
  const db = new FakeD1();
  const discover = await rpc(db, 'server/discover', {}, null);
  assert.equal(discover.response.status, 200);
  assert.deepEqual(discover.json.result.supportedVersions, ['2026-07-28']);
  const listing = await rpc(db, 'tools/list', {}, null);
  assert.equal(listing.response.status, 200);
  assert.ok(listing.json.result.tools.some(item => item.name === 'office_submit_result'));
  assert.ok(listing.json.result.tools.every(item => item.inputSchema?.type === 'object'));
  const missing = await rpc(db, 'tools/call', { name: 'office_status', arguments: {} }, null);
  assert.equal(missing.response.status, 401);
  assert.equal(db.rows.size, 0);
  assert.equal(db.reads, 0);
});

test('MCP status before browser import reports no state and never initializes the office', async () => {
  const db = new FakeD1();
  const status = await tool(db, 'office_status');
  assertToolSuccess(status);
  assert.equal(status.payload.initialized, false);
  assert.equal(status.payload.revision, 0);
  const create = await tool(db, 'office_create_task', { title: 'Tugas', expected_revision: 0 });
  assert.equal(create.result?.isError, true);
  assert.equal(db.rows.size, 0);
  assert.equal(db.writes, 0);
});

test('MCP rejects unknown arguments including object-prototype property names', async () => {
  const db = new FakeD1();
  for (const key of ['unexpected', 'constructor', '__proto__']) {
    const call = await tool(db, 'office_status', Object.fromEntries([[key, 'untrusted']]));
    assert.equal(call.result?.isError, true, `${key} must not bypass additionalProperties:false`);
  }
  assert.equal(db.reads, 0);
  assert.equal(db.writes, 0);
});

test('MCP creates, starts, and submits real task results for review without approval', async () => {
  const db = new FakeD1();
  await bootstrap(db);
  const created = await tool(db, 'office_create_task', {
    title: 'Laporan keuangan bulanan', description: 'Gunakan data yang disediakan; jangan mengarang angka.',
    assignee: 'ayu', priority: 'high', dueDate: '2026-12-20', expected_revision: 1
  });
  assertToolSuccess(created);
  assert.equal(created.payload.revision, 2);
  assert.equal(created.payload.task.status, 'todo');
  assert.equal(created.payload.task.output, '');
  assert.equal(created.payload.task.isSample, false);
  const taskId = created.payload.task.id;
  const started = await tool(db, 'office_start_task', { task_id: taskId, expected_revision: 2 });
  assertToolSuccess(started);
  assert.equal(started.payload.task.status, 'progress');
  assert.equal(started.payload.revision, 3);
  const output = 'Draf format laporan: data transaksi belum disediakan. Lengkapi data sumber sebelum laporan final.';
  const submitted = await tool(db, 'office_submit_result', { task_id: taskId, output, expected_revision: 3 });
  assertToolSuccess(submitted);
  assert.equal(submitted.payload.task.status, 'review');
  assert.equal(submitted.payload.task.output, output);
  assert.equal(submitted.payload.revision, 4);
  const stored = (await api(db)).data;
  assert.equal(stored.state.tasks[0].status, 'review');
  assert.equal(stored.state.tasks[0].history.at(-1).to, 'review');
  assert.equal(stored.state.tasks.some(item => item.status === 'done'), false);
  const repeat = await tool(db, 'office_submit_result', { task_id: taskId, output, expected_revision: 3 });
  assertToolSuccess(repeat);
  assert.equal(repeat.payload.revision, 4);
  assert.equal((await api(db)).data.revision, 4);
  const modified = await tool(db, 'office_submit_result', { task_id: taskId, output: 'Hasil pengganti', expected_revision: 4 });
  assert.equal(modified.result?.isError, true);
  const restart = await tool(db, 'office_start_task', { task_id: taskId, expected_revision: 4 });
  assert.equal(restart.result?.isError, true);
  assert.equal((await api(db)).data.state.tasks[0].output, output);
});

test('MCP stale writes and blank result submissions do not mutate data', async () => {
  const db = new FakeD1();
  const task = makeTask({ title: 'Tugas pengujian' });
  await bootstrap(db, { ...emptyState(), tasks: [task] });
  const before = clone(db.rows.get('owner-a'));
  const stale = await tool(db, 'office_start_task', { task_id: task.id, expected_revision: 0 });
  assert.equal(stale.result?.isError, true);
  assert.equal(stale.payload?.revision, 1);
  const missingRevision = await tool(db, 'office_submit_result', { task_id: task.id, output: 'Draf' });
  assert.equal(missingRevision.result?.isError, true);
  const empty = await tool(db, 'office_submit_result', { task_id: task.id, output: '   ', expected_revision: 1 });
  assert.equal(empty.result?.isError, true);
  assert.deepEqual(db.rows.get('owner-a'), before);
});

test('MCP list hides samples by default, honors filters, and blocks changes to completed tasks', async () => {
  const db = new FakeD1();
  const initial = createInitialState();
  const real = makeTask({ title: 'Pekerjaan Ayu', assignee: 'ayu' });
  initial.tasks.push(real);
  await bootstrap(db, initial);
  const listing = await tool(db, 'office_list_tasks', { assignee: 'ayu' });
  assertToolSuccess(listing);
  assert.deepEqual(listing.payload.tasks.map(item => item.id), [real.id]);
  const samples = await tool(db, 'office_list_tasks', { include_samples: true, assignee: 'ayu' });
  assertToolSuccess(samples);
  assert.equal(samples.payload.tasks.length, 2);
  const withDone = clone(initial);
  withDone.tasks[withDone.tasks.length - 1] = { ...real, status: 'done', output: 'Hasil ditinjau oleh direktur.' };
  await api(db, '/api/office', { method: 'PUT', data: { state: withDone, expectedRevision: 1 } });
  const locked = await tool(db, 'office_submit_result', { task_id: real.id, output: 'Mengganti hasil final', expected_revision: 2 });
  assert.equal(locked.result?.isError, true);
  const restart = await tool(db, 'office_start_task', { task_id: real.id, expected_revision: 2 });
  assert.equal(restart.result?.isError, true);
  assert.equal((await api(db)).data.state.tasks.at(-1).status, 'done');
});
