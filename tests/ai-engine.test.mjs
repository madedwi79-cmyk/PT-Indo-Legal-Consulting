import test from 'node:test';
import assert from 'node:assert/strict';
import { handleAiDraft } from '../lib/ai-engine.mjs';
const url = 'https://office.example.test/api/ai/draft';
function req(body, headers = {}) {
  return new Request(url, { method: 'POST', headers: { 'Origin': 'https://office.example.test', 'Content-Type': 'application/json', 'oai-authenticated-user-id': 'test-user', ...headers }, body: JSON.stringify(body) });
}
test('requires authentication', async () => {
  const r = await handleAiDraft(req({employee:'alice',instruction:'Ringkas tugas'}, {'oai-authenticated-user-id':''}), { OPENAI_API_KEY:'test' });
  assert.equal(r.status, 401);
});
test('rejects cross-site request', async () => {
  const r = await handleAiDraft(req({employee:'alice',instruction:'Ringkas tugas'}, {Origin:'https://evil.example'}), { OPENAI_API_KEY:'test' });
  assert.equal(r.status, 403);
});
test('rejects unknown employee', async () => {
  const r = await handleAiDraft(req({employee:'unknown',instruction:'Ringkas tugas'}), { OPENAI_API_KEY:'test' });
  assert.equal(r.status, 400);
});
test('requires configured API key', async () => {
  const r = await handleAiDraft(req({employee:'alice',instruction:'Ringkas tugas'}), {});
  assert.equal(r.status, 503);
});
test('returns draft without writing or approving', async () => {
  let payload;
  const fakeFetch = async (_url, opts) => {
    payload = JSON.parse(opts.body);
    return new Response(JSON.stringify({output:[{content:[{type:'output_text',text:'Draf ringkasan.'}]}]}), {status:200});
  };
  const r = await handleAiDraft(req({employee:'alice',instruction:'Ringkas tugas'}), {OPENAI_API_KEY:'test'}, fakeFetch);
  assert.equal(r.status, 200);
  const data = await r.json();
  assert.equal(data.draft, 'Draf ringkasan.');
  assert.equal(data.approval_required, true);
  assert.equal(payload.store, false);
});
