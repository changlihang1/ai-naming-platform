import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { MOCK_API_KEYS, MOCK_ANSWERS, MOCK_MODELS, startMockOpenAI, startMockSupabase } from './support/mocks.mjs';

let upstream;
let supabase;
let app;
let base;

const PROVIDERS = [
  { key: 'doubao', label: '豆包', style: 'guofeng', styleLabel: '国风' },
  { key: 'deepseek', label: 'DeepSeek', style: 'modern', styleLabel: '现代简约' },
  { key: 'qwen', label: '通义千问', style: 'modern', styleLabel: '现代简约' },
  { key: 'kimi', label: 'Kimi', style: 'english', styleLabel: '英文名字' },
];

const listen = (server) => new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(0, '127.0.0.1', () => resolve(server.address().port));
});

const close = (server) => new Promise((resolve) => {
  server.closeAllConnections?.();
  server.close(() => resolve());
});

before(async () => {
  upstream = await startMockOpenAI({ delayMs: 9 });
  supabase = await startMockSupabase();
  for (const provider of PROVIDERS) {
    const key = provider.key;
    process.env[`${key.toUpperCase()}_API_KEY`] = MOCK_API_KEYS[key];
    process.env[`${key.toUpperCase()}_MODEL`] = MOCK_MODELS[key];
    process.env[`${key.toUpperCase()}_BASE_URL`] = `${upstream.url}/${key}`;
  }
  process.env.SUPABASE_URL = supabase.url;
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';
  delete process.env.SUPABASE_ANON_KEY;
  const { createLocalServer } = await import('../server/local-server.js');
  app = createLocalServer();
  base = `http://127.0.0.1:${await listen(app)}`;
});

after(async () => {
  await close(app);
  await upstream.close();
  await supabase.close();
});

async function generate({ requirement, model = 'doubao', style = 'guofeng' }) {
  const startedAt = Date.now();
  const response = await fetch(`${base}/api/name`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ requirement, model, style }),
  });
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let raw = '';
  const rawChunks = [];
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    const piece = decoder.decode(value, { stream: true });
    raw += piece;
    rawChunks.push({ atMs: Date.now() - startedAt, bytes: piece.length });
  }
  raw += decoder.decode();
  return { response, raw, rawChunks, events: parseSse(raw), durationMs: Date.now() - startedAt };
}

function parseSse(raw) {
  return raw.split('\n\n').filter((block) => block.trim()).map((block) => {
    let event = 'message';
    const dataLines = [];
    for (const line of block.split('\n')) {
      if (line.startsWith('event: ')) event = line.slice(7).trim();
      if (line.startsWith('data: ')) dataLines.push(line.slice(6));
    }
    return { event, data: JSON.parse(dataLines.join('\n')) };
  });
}

test('GET /api/models 返回四家模型状态且绝不泄露密钥', async () => {
  const response = await fetch(`${base}/api/models`);
  const json = await response.json();
  assert.equal(response.status, 200);
  assert.equal(json.models.length, 4);
  assert.ok(json.models.every((model) => model.configured));
  assert.deepEqual(json.models.map((model) => model.key), ['doubao', 'deepseek', 'qwen', 'kimi']);
  for (const secret of ['test-doubao-key', 'test-deepseek-key', 'test-qwen-key', 'test-kimi-key', 'test-service-key']) assert.ok(!JSON.stringify(json).includes(secret));
  assert.ok(json.models.every((model) => !('apiKey' in model) && !('baseURL' in model)));
});

test('阶段 1：豆包单模型流式生成 → 按增量到达 → 完整写入 history', async () => {
  const requirement = '男孩、国风、简约，希望有书卷气';
  const result = await generate({ requirement, model: 'doubao', style: 'guofeng' });
  assert.equal(result.response.status, 200);
  assert.match(result.response.headers.get('content-type'), /^text\/event-stream/);
  assert.equal(result.response.headers.get('x-accel-buffering'), 'no');
  assert.ok(result.rawChunks.length >= 3, '浏览器应收到多个流式分片，而不是结束后一次性返回');
  assert.ok(result.rawChunks.at(-1).atMs - result.rawChunks[0].atMs >= 50, '首片应明显早于尾片到达');

  const { events } = result;
  assert.equal(events[0].event, 'start');
  assert.equal(events[0].data.model, 'doubao');
  const deltas = events.filter((e) => e.event === 'delta');
  assert.ok(deltas.length >= 20);
  const full = deltas.map((e) => e.data.content).join('');
  assert.equal(full, MOCK_ANSWERS.doubao);
  const done = events.at(-1);
  assert.equal(done.event, 'done');
  assert.equal(done.data.saved, true);
  assert.equal(done.data.chars, [...MOCK_ANSWERS.doubao].length);

  const call = upstream.requests.at(-1);
  assert.equal(call.path, '/doubao/chat/completions');
  assert.equal(call.headers.authorization, 'Bearer test-doubao-key');
  assert.equal(call.body.model, 'doubao-mock');
  assert.equal(call.body.stream, true);
  assert.equal(call.body.messages[0].role, 'system');
  assert.ok(call.body.messages[1].content.includes(`起名需求：${requirement}`));
  assert.ok(call.body.messages[1].content.includes('期望风格：国风'));
  assert.equal(call.path.includes('deepseek') || call.path.includes('qwen') || call.path.includes('kimi'), false);

  assert.equal(supabase.rows.length, 1);
  assert.equal(supabase.rows[0].user_requirement, requirement);
  assert.equal(supabase.rows[0].name_result, MOCK_ANSWERS.doubao);
  assert.equal(supabase.rows[0].model_name, 'doubao-mock');
  const insert = supabase.requests.filter((r) => r.method === 'POST').at(-1);
  assert.equal(insert.headers.apikey, 'test-service-key');
  assert.ok(insert.headers.authorization === 'Bearer test-service-key');
  assert.equal(result.events.some((e) => e.event === 'error'), false);
});

test('阶段 2：同一套代码切换 deepseek、qwen、kimi 和三种风格均成功', async () => {
  const cases = PROVIDERS.slice(1);
  for (const provider of cases) {
    const before = supabase.rows.length;
    const requirement = `测试 ${provider.label} 的统一起名调用，记录 ${provider.styleLabel}`;
    const result = await generate({ requirement, model: provider.key, style: provider.style });
    assert.equal(result.response.status, 200);
    const events = result.events;
    const full = events.filter((e) => e.event === 'delta').map((e) => e.data.content).join('');
    assert.equal(full, MOCK_ANSWERS[provider.key]);
    const done = events.at(-1);
    assert.equal(done.event, 'done');
    assert.equal(done.data.saved, true);
    assert.equal(done.data.model, provider.key);
    assert.equal(done.data.style, provider.style);

    const call = upstream.requests.at(-1);
    assert.equal(call.path, `/${provider.key}/chat/completions`);
    assert.equal(call.headers.authorization, `Bearer ${MOCK_API_KEYS[provider.key]}`);
    assert.equal(call.body.model, MOCK_MODELS[provider.key]);
    assert.equal(call.body.stream, true);
    assert.ok(call.body.messages[1].content.includes(`期望风格：${provider.styleLabel}`));
    assert.equal(supabase.rows.length, before + 1);
    assert.equal(supabase.rows.at(-1).model_name, MOCK_MODELS[provider.key]);
    assert.equal(supabase.rows.at(-1).user_requirement, requirement);
    assert.equal(supabase.rows.at(-1).name_result, MOCK_ANSWERS[provider.key]);
  }
  // 四次真实模拟请求走的是同一上游处理路径，只有配置不同。
  assert.deepEqual(upstream.requests.map((r) => r.path), PROVIDERS.map((p) => `/${p.key}/chat/completions`));
});

test('输入校验：非 POST、非法 JSON、空需求、未知模型或风格都不会触达上游', async () => {
  const upstreamBefore = upstream.requests.length;
  const get = await fetch(`${base}/api/name`);
  assert.equal(get.status, 405);
  assert.equal(get.headers.get('allow'), 'POST');
  const badJson = await fetch(`${base}/api/name`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{oops' });
  assert.equal(badJson.status, 400);
  for (const body of [
    { requirement: 'a', model: 'doubao', style: 'guofeng' },
    { requirement: '  ', model: 'doubao', style: 'guofeng' },
    { requirement: '正常需求', model: '__proto__', style: 'guofeng' },
    { requirement: '正常需求', model: 'constructor', style: 'guofeng' },
    { requirement: '正常需求', model: 'gpt', style: 'guofeng' },
    { requirement: '正常需求', model: 'doubao', style: 'unknown' },
  ]) {
    const response = await fetch(`${base}/api/name`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    assert.equal(response.status, 400);
    assert.ok((await response.json()).error.length > 0);
  }
  assert.equal(upstream.requests.length, upstreamBefore);
});

test('上游失败返回脱敏的 SSE error，不保存半成品或泄漏诊断内容', async () => {
  const before = supabase.rows.length;
  const result = await generate({ requirement: '请触发 __upstream_fail__ 的异常', model: 'doubao', style: 'modern' });
  assert.equal(result.response.status, 200);
  assert.equal(result.events[0].event, 'start');
  const errorEvent = result.events.at(-1);
  assert.equal(errorEvent.event, 'error');
  assert.match(errorEvent.data.error, /豆包服务暂时不可用（上游状态 500）/);
  assert.ok(!result.raw.includes('SECRET_UPSTREAM_DIAGNOSTIC'));
  assert.equal(result.events.some((e) => e.event === 'done'), false);
  assert.equal(supabase.rows.length, before);
});

test('GET /api/history 按时间倒序返回、支持 limit、字段与数据库一致', async () => {
  const response = await fetch(`${base}/api/history?limit=2`);
  const json = await response.json();
  assert.equal(response.status, 200);
  assert.equal(json.enabled, true);
  assert.equal(json.items.length, 2);
  assert.deepEqual(json.items.map((item) => item.model_name), ['kimi-mock', 'qwen-mock']);
  assert.ok(json.items[0].created_at > json.items[1].created_at);
  assert.deepEqual(Object.keys(json.items[0]).sort(), ['created_at', 'id', 'model_name', 'name_result', 'user_requirement']);
  for (const item of json.items) assert.ok(!JSON.stringify(item).includes('test-service-key'));

  const all = await (await fetch(`${base}/api/history?limit=999`)).json();
  assert.equal(all.items.length, 4, '目前应有 1 条豆包记录 + 3 条其他模型记录');
  const capped = await (await fetch(`${base}/api/history?limit=999`)).json();
  assert.ok(capped.items.length <= 20);
  const method = await fetch(`${base}/api/history`, { method: 'POST' });
  assert.equal(method.status, 405);
});
