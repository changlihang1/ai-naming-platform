// 仅用于自动化测试 / 离线演示的本地模拟服务，不会随 API 请求访问外网。
import http from 'node:http';

export const MOCK_MODELS = {
  doubao: 'doubao-mock',
  deepseek: 'deepseek-mock',
  qwen: 'qwen-mock',
  kimi: 'kimi-mock',
};

export const MOCK_API_KEYS = {
  doubao: 'test-doubao-key',
  deepseek: 'test-deepseek-key',
  qwen: 'test-qwen-key',
  kimi: 'test-kimi-key',
};

export const MOCK_ANSWERS = {
  doubao: [
    '1. 景行｜jǐng xíng',
    '寓意：出自《诗经·小雅》“高山仰止，景行行止”，景行指光明正大的德行，也有大道、正路之意。',
    '推荐：读音清朗，字形简净；“景”含日光与远景，“行”有笃行之态，书卷气与男孩的明朗气质兼得。',
    '',
    '2. 怀瑾｜huái jǐn',
    '寓意：出自《楚辞·九章》“怀瑾握瑜兮”，瑾、瑜皆为美玉，比喻怀有纯洁美好的品德。',
    '推荐：温润而不柔弱，含蓄而有分量。简约两字，把古典的珍重与少年的赤诚藏进名字里。',
    '',
    '3. 知远｜zhī yuǎn',
    '寓意：化用诸葛亮《诫子书》“非淡泊无以明志，非宁静无以致远”，知而能远，寓意见识通达、志存高远。',
    '推荐：笔画利落，读来沉稳舒展；既有现代简约的清爽，也保留了国风“致远”的余韵。',
  ].join('\n'),
  deepseek: [
    '1. 云舟｜yún zhōu',
    '寓意：如一叶轻舟行于云水之间，寓意愿你自在从容，也有乘风远行的勇气。',
    '推荐：清朗疏阔，现代而不失诗意，适合追求简约气质的男孩。',
    '',
    '2. 望舒｜wàng shū',
    '寓意：古代神话中为月亮驾车的女神，也指名士的高洁风骨。',
    '推荐：优雅大气，读音舒展，在现代语境中依然清新。',
    '',
    '3. 嘉树｜jiā shù',
    '寓意：出自《楚辞》“后皇嘉树，橘徕服兮”，赞美挺拔美好的树木。',
    '推荐：端正温厚，寓意品格美好、茁壮成长。',
  ].join('\n'),
  qwen: [
    '1. 一诺｜yī nuò',
    '寓意：取“一诺千金”之意，重信守诺，言行有分量。',
    '推荐：简洁有力，现代感强，读来干脆明亮。',
    '',
    '2. 清禾｜qīng hé',
    '寓意：清风拂过禾苗，意象自然清新，充满生长的力量。',
    '推荐：柔和耐听，简约而不单调。',
    '',
    '3. 星野｜xīng yě',
    '寓意：旷野上的星光，寓意心怀辽阔，也能保有自己的光亮。',
    '推荐：现代而浪漫，适合追求清朗气质的名字。',
  ].join('\n'),
  kimi: [
    '1. Ava｜AY-vuh',
    '寓意：简洁、优雅，带有生命与活力的联想。',
    '推荐：两个音节好读易记，自信大方，适合独立开朗的女生。',
    '',
    '2. Claire｜klair',
    '寓意：源自法语，意为明亮、清澈。',
    '推荐：知性而温柔，拼写直观，适合希望名字有书卷气的孩子。',
    '',
    '3. Iris｜EYE-ris',
    '寓意：源自希腊语，意为彩虹，也是鸢尾花的名字。',
    '推荐：短小有辨识度，寓意多彩与希望，清新而坚定。',
  ].join('\n'),
};

function readRaw(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(server.address().port));
  });
}

function close(server) {
  return new Promise((resolve) => {
    server.closeAllConnections?.();
    server.close(() => resolve());
  });
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** OpenAI 兼容的模拟上游：校验鉴权，按片段发送真实 SSE，支持四家独立路径。 */
export async function startMockOpenAI({ delayMs = 8 } = {}) {
  const requests = [];
  const server = http.createServer(async (req, res) => {
    const raw = await readRaw(req);
    let body;
    try {
      body = JSON.parse(raw);
    } catch {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: { message: 'invalid json' } }));
      return;
    }
    const provider = req.url?.split('/')[1];
    requests.push({ method: req.method, path: req.url, headers: req.headers, body });
    const expected = MOCK_API_KEYS[provider];
    if (!expected || req.method !== 'POST' || req.url !== `/${provider}/chat/completions` || req.headers.authorization !== `Bearer ${expected}`) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: { message: 'mock auth rejected' } }));
      return;
    }
    if (body.stream !== true || body.model !== MOCK_MODELS[provider] || !Array.isArray(body.messages) || body.messages.length !== 2) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: { message: 'mock bad request shape' } }));
      return;
    }
    if (body.messages[1].content.includes('__upstream_fail__')) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: { message: 'SECRET_UPSTREAM_DIAGNOSTIC_DO_NOT_LEAK' } }));
      return;
    }

    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache' });
    res.write(': mock heartbeat\n\n');
    res.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { role: 'assistant' }, finish_reason: null }] })}\n\n`);
    const chunks = MOCK_ANSWERS[provider].match(/[\s\S]{1,5}/g);
    for (const content of chunks) {
      if (res.destroyed) return;
      res.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content }, finish_reason: null }] })}\n\n`);
      await sleep(delayMs);
    }
    res.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] })}\n\n`);
    res.write('data: [DONE]\n\n');
    res.end();
  });
  const port = await listen(server);
  return { url: `http://127.0.0.1:${port}`, port, requests, close: () => close(server) };
}

/** Supabase PostgREST 的最小内存替身：支持 name_history 的插入、投影、倒序和 limit。 */
export async function startMockSupabase({ initialRows = [] } = {}) {
  const rows = initialRows.map((row) => ({ ...row }));
  let nextId = rows.reduce((max, row) => Math.max(max, Number(row.id) || 0), 0) + 1;
  let tick = 0;
  const requests = [];
  const server = http.createServer(async (req, res) => {
    const raw = await readRaw(req);
    const url = new URL(req.url || '/', 'http://localhost');
    const key = req.headers.apikey;
    const recorded = { method: req.method, url: req.url, headers: { apikey: key, authorization: req.headers.authorization }, body: raw ? JSON.parse(raw) : null };
    requests.push(recorded);
    if (req.headers.authorization !== `Bearer ${key}` || key !== 'test-service-key') {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ message: 'mock supabase key rejected' }));
      return;
    }
    if (url.pathname !== '/rest/v1/name_history') {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ message: 'relation not found' }));
      return;
    }
    if (req.method === 'POST') {
      const incoming = Array.isArray(recorded.body) ? recorded.body : [recorded.body];
      for (const item of incoming) {
        const { user_requirement, name_result, model_name } = item;
        if (typeof user_requirement !== 'string' || typeof name_result !== 'string' || typeof model_name !== 'string') {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ message: 'null value in column violates not-null constraint' }));
          return;
        }
        tick += 1;
        rows.push({ id: nextId++, user_requirement, name_result, model_name, created_at: new Date(Date.now() + tick).toISOString() });
      }
      res.writeHead(201, { 'Content-Type': 'application/json' });
      res.end();
      return;
    }
    if (req.method === 'GET') {
      let result = [...rows];
      if (url.searchParams.get('order')?.startsWith('created_at.desc')) result.sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id);
      const limit = Number(url.searchParams.get('limit'));
      if (Number.isFinite(limit) && limit > 0) result = result.slice(0, limit);
      const select = url.searchParams.get('select');
      if (select && select !== '*') {
        const fields = select.split(',');
        result = result.map((row) => Object.fromEntries(fields.map((field) => [field, row[field]])));
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(result));
      return;
    }
    res.writeHead(405, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ message: 'method not allowed' }));
  });
  const port = await listen(server);
  return { url: `http://127.0.0.1:${port}`, port, rows, requests, close: () => close(server) };
}
