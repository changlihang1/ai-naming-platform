// 唯一的模型调用实现：四家供应商共用这一份请求、SSE 解析与错误处理逻辑。

function fail(message) {
  const error = new Error(message);
  error.isPublic = true;
  return error;
}

/** 解析一条 SSE 事件块，返回其中的正文增量；注释、心跳等空块直接跳过。 */
function decodeEventBlock(block) {
  const data = block
    .split('\n')
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).replace(/^ /, ''))
    .join('\n');
  if (!data.trim()) return { deltas: [], done: false };
  if (data.trim() === '[DONE]') return { deltas: [], done: true };

  let event;
  try {
    event = JSON.parse(data);
  } catch {
    throw fail('模型返回的数据格式异常，请稍后重试');
  }
  if (event?.error) throw fail('模型服务返回错误，请稍后重试');

  const choice = event?.choices?.[0];
  if (choice?.finish_reason === 'content_filter') throw fail('生成内容被模型安全策略拦截，请调整需求后重试');
  const content = choice?.delta?.content ?? choice?.delta?.text;
  if (typeof content !== 'string' || !content) return { deltas: [], done: false };
  return { deltas: [content], done: false };
}

/**
 * 把上游 OpenAI 兼容的 SSE 响应转成 UTF-8 字符串增量。
 * 网络分片可能从任意位置切断 JSON、中文多字节字符或 CRLF，因此必须用流式解码并缓冲到事件边界。
 * @param {ReadableStream<Uint8Array>} body
 * @returns {AsyncGenerator<string>}
 */
export async function* parseOpenAISse(body) {
  if (!body || typeof body.getReader !== 'function') throw fail('模型服务没有返回可读取的数据流');
  const reader = body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let ended = false;

  const consume = (block) => {
    const result = decodeEventBlock(block);
    return result;
  };

  try {
    while (!ended) {
      const { value, done } = await reader.read();
      if (done) {
        buffer += decoder.decode();
        buffer = buffer.replace(/\r\n?/g, '\n');
        ended = true;
      } else {
        buffer += decoder.decode(value, { stream: true });
        buffer = buffer.replace(/\r\n/g, '\n');
      }

      let boundary;
      while ((boundary = buffer.indexOf('\n\n')) !== -1) {
        const block = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        const { deltas, done: streamDone } = consume(block);
        if (streamDone) return;
        for (const delta of deltas) yield delta;
      }
    }
    // 容错：少数网关在最后一条 data 后没有补空行就关闭连接。
    if (buffer.trim()) {
      const { deltas, done } = consume(buffer);
      if (!done) for (const delta of deltas) yield delta;
    }
  } finally {
    // 正常读完或提前 return 时释放读取器；网络异常由上层统一处理。
    try {
      reader.releaseLock();
    } catch {
      // 已释放则忽略
    }
  }
}

/** 将上游 HTTP 状态码转换为不泄露内部细节、对用户有行动指引的提示。 */
function messageForHttpError(config, status) {
  if (status === 401 || status === 403) return `${config.label}密钥无效或没有该模型的权限，请检查 ${config.envName} 与模型权限`;
  if (status === 404) return `未找到${config.label}模型「${config.model}」，请核对模型 ID 与接口地址`;
  if (status === 429) return `${config.label}请求过于频繁或账户额度不足，请稍后重试`;
  if (status === 400 || status === 422) return `${config.label}拒绝了本次请求，请检查模型 ID 与账户配置`;
  return `${config.label}服务暂时不可用（上游状态 ${status}），请稍后重试`;
}

/**
 * 发送一次流式 Chat Completions 请求并累计全文。
 * @param {{config: {label:string,baseURL:string,apiKey:string,model:string,envName?:string}, messages: object[], signal?: AbortSignal, onDelta: (text:string)=>void}} params
 */
export async function streamChatCompletion({ config, messages, signal, onDelta }) {
  if (!config?.apiKey) {
    const error = fail(`${config?.label || '所选模型'}尚未配置密钥，请先在服务端 .env 中填写对应环境变量`);
    error.status = 503;
    throw error;
  }

  let upstream;
  try {
    upstream = await fetch(`${config.baseURL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({ model: config.model, messages, stream: true }),
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw fail(`无法连接${config.label}模型服务，请稍后重试`);
  }

  if (!upstream.ok) {
    await upstream.body?.cancel().catch(() => {});
    throw fail(messageForHttpError(config, upstream.status));
  }
  if (!upstream.body) throw fail(`${config.label}没有返回数据流，请稍后重试`);

  let fullText = '';
  try {
    for await (const delta of parseOpenAISse(upstream.body)) {
      fullText += delta;
      onDelta(delta);
    }
  } catch (error) {
    if (signal?.aborted) throw error;
    if (error?.isPublic) throw error;
    throw fail(`${config.label}的响应在生成中断开，请稍后重试`);
  }
  if (!fullText.trim()) throw fail('模型没有返回有效内容，请换一种需求描述后重试');
  return { text: fullText, model: config.model, provider: config.label };
}
