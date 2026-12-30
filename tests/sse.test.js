import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseOpenAISse, streamChatCompletion } from '../api/_openai.js';

const encoder = new TextEncoder();

function byteStream(text, cuts = []) {
  const bytes = encoder.encode(text);
  const pieces = [];
  let start = 0;
  for (const cut of cuts) {
    if (cut <= start || cut >= bytes.length) continue;
    pieces.push(bytes.slice(start, cut));
    start = cut;
  }
  pieces.push(bytes.slice(start));
  return new ReadableStream({ start(controller) { for (const piece of pieces) controller.enqueue(piece); controller.close(); } });
}

async function collect(body) {
  let text = '';
  for await (const delta of parseOpenAISse(body)) text += delta;
  return text;
}

test('SSE 增量在任意字节位置被切断（包括中文多字节字符）仍能无损还原', async () => {
  const sample = [
    ': heartbeat',
    '',
    `data: ${JSON.stringify({ choices: [{ delta: { role: 'assistant' }, finish_reason: null }] })}`,
    '',
    `data: ${JSON.stringify({ choices: [{ delta: { content: '云舟，清和。' }, finish_reason: null }] })}`,
    '',
    `data: ${JSON.stringify({ choices: [{ delta: { content: '  吉祥如意✨' }, finish_reason: null }] })}`,
    '',
    'data: [DONE]',
    '',
  ].join('\n');
  const cuts = Array.from({ length: sample.length * 3 }, (_, i) => i + 1);
  assert.equal(await collect(byteStream(sample, cuts)), '云舟，清和。  吉祥如意✨');
});

test('SSE 支持 CRLF、注释行、多行 data 与末尾没有空行的容错', async () => {
  const sample = ': ping\r\n\r\ndata: {"choices":[{"delta":{"content":"景"}}]}\r\n\r\n' +
    'data: {"choices":\r\ndata: [{"delta":{"content":"行"}}]}\r\n\r\n' +
    'data: {"choices":[{"delta":{"content":"。"},"finish_reason":"stop"}]}';
  assert.equal(await collect(byteStream(sample, [7, 11, 20, 41, 65])), '景行。');
});

test('[DONE] 之后的数据被忽略，非文本增量被跳过', async () => {
  const sample = 'data: {"choices":[{"delta":{"reasoning_content":"内部思考"}}]}\n\n' +
    'data: {"choices":[{"delta":{"content":"正文"}}]}\n\n' +
    'data: [DONE]\n\n' +
    'data: {"choices":[{"delta":{"content":"不应出现"}}]}\n\n';
  assert.equal(await collect(byteStream(sample, [3, 29, 50])), '正文');
});

test('上游错误事件、非法 JSON、安全策略拦截映射为可公开提示', async () => {
  const cases = [
    ['data: {"error":{"message":"SECRET upstream details"}}\n\n', '模型服务返回错误，请稍后重试'],
    ['data: {broken-json}\n\n', '模型返回的数据格式异常，请稍后重试'],
    ['data: {"choices":[{"delta":{"content":"部分"},"finish_reason":"content_filter"}]}\n\n', '生成内容被模型安全策略拦截，请调整需求后重试'],
  ];
  for (const [sample, expected] of cases) {
    await assert.rejects(() => collect(byteStream(sample)), (error) => error.isPublic === true && error.message === expected && !error.message.includes('SECRET'));
  }
});

test('streamChatCompletion 使用一份请求代码读取不同配置、只回传 delta.content 并累计全文', async () => {
  const calls = [];
  const fakeFetch = async (url, options) => {
    calls.push({ url, options });
    const sse = 'data: {"choices":[{"delta":{"content":"甲"}}]}\n\ndata: {"choices":[{"delta":{"content":"乙"}}]}\n\ndata: [DONE]\n\n';
    return new Response(new ReadableStream({ start(c) { c.enqueue(encoder.encode(sse)); c.close(); } }), { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
  };
  // 在生产代码里 streamChatCompletion 直接引用全局 fetch；替换全局函数来观察请求形状。
  const originalFetch = globalThis.fetch;
  globalThis.fetch = fakeFetch;
  try {
    const deltas = [];
    const result = await streamChatCompletion({
      config: { label: '通义千问', baseURL: 'https://example.invalid/compatible-mode/v1', apiKey: 'unit-test-key', model: 'qwen-unit' },
      messages: [{ role: 'system', content: 's' }, { role: 'user', content: 'u' }],
      onDelta: (text) => deltas.push(text),
    });
    assert.equal(result.text, '甲乙');
    assert.equal(result.model, 'qwen-unit');
    assert.deepEqual(deltas, ['甲', '乙']);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'https://example.invalid/compatible-mode/v1/chat/completions');
    assert.equal(calls[0].options.headers.Authorization, 'Bearer unit-test-key');
    assert.deepEqual(JSON.parse(calls[0].options.body), { model: 'qwen-unit', messages: [{ role: 'system', content: 's' }, { role: 'user', content: 'u' }], stream: true });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('源码中没有按供应商分叉的调用代码或硬编码密钥', async () => {
  const source = await readFile(new URL('../api/_openai.js', import.meta.url), 'utf8');
  assert.ok(!/sk-[a-zA-Z0-9]{10,}/.test(source));
  assert.ok(!/doubao|deepseek|qwen|kimi/.test(source), '统一调用器不应出现任何供应商专属名称或分支');
});
