// 阶段 1 · 单模型版：只调用豆包（火山方舟），一套流程先跑通。
import { createClient } from '@supabase/supabase-js';

const SYSTEM_PROMPT = [
  '你是一位专业的中文起名顾问，文学功底扎实，表达克制而温暖。',
  '请根据用户的起名需求，给出 3 组不同的名字方案。',
  '每组都必须包含：名字、读音或含义解释、推荐理由；如果是英文名，请说明含义与中文对应感觉。',
  '输出要求：使用简洁的纯文本，按 1、2、3 编号；每组不超过 90 个汉字；不要输出代码块、JSON 或额外的免责声明。',
  '名字要积极、好读、好记，避免生僻字和谐音歧义。',
].join('\n');

function sendJson(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(payload));
}

async function readJson(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 16 * 1024) throw new Error('TOO_LARGE');
    chunks.push(chunk);
  }
  const text = req.body ? String(req.body) : Buffer.concat(chunks).toString('utf8');
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    throw new Error('BAD_JSON');
  }
}

function cleanError(error) {
  if (error?.name === 'AbortError') return '已停止生成';
  return error?.message || '未知错误';
}

/**
 * 把 OpenAI 兼容接口的 SSE 字节流转换为 delta.content 文本。
 * 处理半行、CRLF、注释行与多行 data，不依赖任何供应商私有字段。
 */
async function* parseSse(body) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (value) buffer += decoder.decode(value, { stream: true });
      if (done) buffer += decoder.decode();
      buffer = buffer.replace(/\r\n/g, '\n');
      let boundary;
      while ((boundary = buffer.indexOf('\n\n')) >= 0) {
        const block = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        const data = block.split('\n').filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trimStart()).join('\n').trim();
        if (!data) continue;
        if (data === '[DONE]') return;
        let event;
        try {
          event = JSON.parse(data);
        } catch {
          throw new Error('模型返回了无法解析的数据');
        }
        if (event.error) throw new Error('模型服务返回错误，请稍后重试');
        const choice = event.choices?.[0];
        const content = choice?.delta?.content;
        if (typeof content === 'string' && content) yield content;
        if (choice?.finish_reason === 'content_filter') throw new Error('生成内容被模型安全策略拦截，请调整需求后重试');
      }
      if (done) break;
    }
  } finally {
    reader.releaseLock();
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: '只支持 POST 请求' });
  }

  let payload;
  try {
    payload = await readJson(req);
  } catch (error) {
    return sendJson(res, error.message === 'TOO_LARGE' ? 413 : 400, { error: error.message === 'TOO_LARGE' ? '请求内容过大' : '请求不是合法的 JSON' });
  }

  const requirement = typeof payload.requirement === 'string' ? payload.requirement.trim() : '';
  if (requirement.length < 2 || requirement.length > 300) {
    return sendJson(res, 400, { error: '请输入 2～300 个字的起名需求' });
  }

  const apiKey = process.env.DOUBAO_API_KEY?.trim();
  const model = process.env.DOUBAO_MODEL?.trim() || 'doubao-seed-1-6-250615';
  const baseURL = (process.env.DOUBAO_BASE_URL?.trim() || 'https://ark.cn-beijing.volces.com/api/v3').replace(/\/+$/, '');
  if (!apiKey) return sendJson(res, 503, { error: '尚未配置豆包密钥，请在 .env 中填写 DOUBAO_API_KEY' });

  const supabaseURL = process.env.SUPABASE_URL?.trim();
  const supabaseKey = process.env.SUPABASE_ANON_KEY?.trim();
  const supabase = supabaseURL && supabaseKey ? createClient(supabaseURL, supabaseKey, { auth: { persistSession: false, autoRefreshToken: false } }) : null;

  const controller = new AbortController();
  let finished = false;
  res.on('close', () => {
    if (!finished) controller.abort();
  });

  let upstream;
  try {
    upstream = await fetch(`${baseURL}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model, stream: true, messages: [{ role: 'system', content: SYSTEM_PROMPT }, { role: 'user', content: `我的起名需求：${requirement}` }] }),
      signal: controller.signal,
    });
  } catch (error) {
    if (controller.signal.aborted) return res.end();
    return sendJson(res, 502, { error: `无法连接模型服务：${cleanError(error)}` });
  }

  if (!upstream.ok || !upstream.body) {
    await upstream.body?.cancel().catch(() => {});
    const status = upstream.status === 400 || upstream.status === 422 ? 400 : 502;
    return sendJson(res, status, { error: upstream.status === 401 || upstream.status === 403 ? '豆包密钥无效或无权限，请检查 DOUBAO_API_KEY' : `模型服务暂时不可用（上游状态 ${upstream.status}）` });
  }

  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', 'X-Content-Type-Options': 'nosniff' });
  let result = '';
  try {
    for await (const delta of parseSse(upstream.body)) {
      result += delta;
      res.write(delta);
    }
    if (!result.trim()) throw new Error('模型没有返回有效内容，请换一种需求描述重试');
    finished = true;
    if (supabase) {
      const { error } = await supabase.from('name_history').insert({ user_requirement: requirement, name_result: result, model_name: model });
      if (error) res.write('\n\n[提示：名字已生成，但历史记录未能写入 Supabase，请检查建表 SQL、RLS 与密钥]');
    } else {
      res.write('\n\n[提示：名字已生成，但尚未配置 Supabase，历史记录未保存]');
    }
    res.end();
  } catch (error) {
    if (!res.writableEnded) {
      if (!res.headersSent) return sendJson(res, 502, { error: cleanError(error) });
      res.end(`\n\n[生成中断：${cleanError(error)}]`);
    }
  }
}
