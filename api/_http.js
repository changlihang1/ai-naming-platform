export const MAX_BODY_BYTES = 16 * 1024;

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
  }
}

export function sendJson(res, status, payload, extraHeaders = {}) {
  if (res.writableEnded) return;
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  });
  res.end(JSON.stringify(payload));
}

/**
 * Vercel 的 Node Function 会预先填充 req.body；本地 Node 服务则传入可读流。
 * 两种入口都用同一个 API 处理器，保持开发与线上行为一致。
 */
export async function readJsonBody(req) {
  if (req.body !== undefined) {
    let parsed = req.body;
    if (Buffer.isBuffer(parsed)) parsed = parsed.toString('utf8');
    if (typeof parsed === 'string') {
      try {
        parsed = JSON.parse(parsed);
      } catch {
        throw new HttpError(400, '请求内容不是合法的 JSON');
      }
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new HttpError(400, '请求内容应为 JSON 对象');
    return parsed;
  }

  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new HttpError(413, '请求内容过大');
    chunks.push(chunk);
  }
  if (!size) return {};
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not an object');
    return parsed;
  } catch {
    throw new HttpError(400, '请求内容不是合法的 JSON');
  }
}

/** 服务端对浏览器使用标准 SSE：event + JSON data，结构与上游供应商解耦。 */
export function writeSse(res, event, data) {
  if (res.writableEnded) return false;
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  return true;
}

export function publicErrorMessage(error, fallback = '服务暂时不可用，请稍后重试') {
  if (error?.isPublic) return error.message;
  if (error?.name === 'TimeoutError') return '生成超时，请稍后重试';
  return fallback;
}
