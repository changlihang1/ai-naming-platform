// 阶段 2 · 多模型版：一份 modelConfigMap + 一套共用调用代码。
import { STYLES, modelConfigMap } from './_config.js';
import { buildMessages } from './_prompt.js';
import { streamChatCompletion } from './_openai.js';
import { saveNameHistory } from './_supabase.js';
import { HttpError, publicErrorMessage, readJsonBody, sendJson, writeSse } from './_http.js';
import { isDemoMode, streamDemoCompletion } from './_demo.js';

const GENERATION_TIMEOUT_MS = 55_000;

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: '只支持 POST 请求' }, { Allow: 'POST' });
  }

  let payload;
  try {
    payload = await readJsonBody(req);
  } catch (error) {
    if (error instanceof HttpError) return sendJson(res, error.status, { error: error.message });
    return sendJson(res, 400, { error: '请求内容无法解析' });
  }

  const requirement = typeof payload.requirement === 'string' ? payload.requirement.trim() : '';
  if (requirement.length < 2 || requirement.length > 300) {
    return sendJson(res, 400, { error: '请输入 2～300 个字的起名需求' });
  }

  const modelKey = typeof payload.model === 'string' && payload.model ? payload.model : 'doubao';
  const config = Object.hasOwn(modelConfigMap, modelKey) ? modelConfigMap[modelKey] : null;
  if (!config) return sendJson(res, 400, { error: '请选择有效的模型：doubao、deepseek、qwen 或 kimi' });

  const style = typeof payload.style === 'string' && payload.style ? payload.style : 'guofeng';
  if (!Object.hasOwn(STYLES, style)) return sendJson(res, 400, { error: '请选择有效的起名风格：国风、现代简约或英文名字' });

  const demo = isDemoMode();
  if (!config.apiKey && !demo) {
    return sendJson(res, 503, { error: `${config.label}尚未配置密钥，请先在服务端 .env 中填写对应环境变量` });
  }

  const messages = buildMessages({ requirement, style });
  const clientAbort = new AbortController();
  let clientGone = false;
  // Node/Vercel 的 ServerResponse：连接在响应完成前关闭，说明用户停止了生成。
  res.on('close', () => {
    if (!res.writableEnded) {
      clientGone = true;
      clientAbort.abort();
    }
  });
  const timeoutSignal = AbortSignal.timeout(GENERATION_TIMEOUT_MS);
  const signal = AbortSignal.any([clientAbort.signal, timeoutSignal]);

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
    'X-Content-Type-Options': 'nosniff',
  });
  res.flushHeaders?.();
  writeSse(res, 'start', { model: modelKey, label: config.label, style, ...(demo ? { demo: true } : {}) });

  let result;
  try {
    const onDelta = (text) => writeSse(res, 'delta', { content: text });
    result = demo
      ? await streamDemoCompletion({ config, requirement, style, signal, onDelta })
      : await streamChatCompletion({
          config: { ...config, envName: `${modelKey.toUpperCase()}_API_KEY` },
          messages,
          signal,
          onDelta,
        });
  } catch (error) {
    if (clientGone) return;
    const timedOut = timeoutSignal.aborted;
    const message = timedOut ? '生成超时，请稍后重试' : publicErrorMessage(error, '生成过程中出现异常，请稍后重试');
    if (!timedOut && !error?.isPublic) console.error('[api/name] generation failed:', error?.message || 'unknown');
    writeSse(res, 'error', { error: message });
    res.end();
    return;
  }

  if (clientGone) return;

  // 演示模式的内置示例不写数据库，done.saved 始终明确为 false，绝不伪装成已入库。
  if (demo) {
    writeSse(res, 'done', {
      saved: false,
      saveReason: 'demo_mode',
      demo: true,
      model: modelKey,
      label: config.label,
      style,
      chars: [...result.text].length,
    });
    res.end();
    return;
  }

  let history;
  try {
    history = await saveNameHistory({ requirement, result: result.text, modelName: config.model });
  } catch (error) {
    console.error('[api/name] unexpected history error:', error?.message || 'unknown');
    history = { saved: false, reason: 'history_write_failed' };
  }
  if (clientGone) return;

  writeSse(res, 'done', {
    saved: history.saved,
    ...(history.saved ? {} : { saveReason: history.reason }),
    model: modelKey,
    label: config.label,
    style,
    chars: [...result.text].length,
  });
  res.end();
}
