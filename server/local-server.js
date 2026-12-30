// 本地零依赖预览：复用与 Vercel Functions 完全相同的 api/*.js 处理器。
// 用法：npm start（默认 http://127.0.0.1:3000）
import { readFile } from 'node:fs/promises';
import http from 'node:http';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import dotenv from 'dotenv';
import nameHandler from '../api/name.js';
import modelsHandler from '../api/models.js';
import historyHandler from '../api/history.js';
import { sendJson } from '../api/_http.js';

dotenv.config({ quiet: true });

const INDEX_PATH = fileURLToPath(new URL('../index.html', import.meta.url));
const routes = new Map([
  ['/api/name', nameHandler],
  ['/api/models', modelsHandler],
  ['/api/history', historyHandler],
]);

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

export function createLocalServer() {
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', 'http://localhost');
      const apiHandler = routes.get(url.pathname);
      if (apiHandler) {
        await apiHandler(req, res);
        return;
      }

      if (req.method === 'GET' || req.method === 'HEAD') {
        if (url.pathname === '/' || url.pathname === '/index.html') {
          const html = await readFile(INDEX_PATH);
          res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': html.length });
          res.end(req.method === 'HEAD' ? undefined : html);
          return;
        }
        if (url.pathname === '/favicon.ico') {
          res.writeHead(204, SECURITY_HEADERS);
          res.end();
          return;
        }
      }
      sendJson(res, 404, { error: '未找到该资源' }, SECURITY_HEADERS);
    } catch (error) {
      console.error('[local-server] unhandled error:', error?.message || 'unknown');
      if (!res.headersSent) sendJson(res, 500, { error: '本地服务内部错误' });
      else if (!res.writableEnded) res.end();
    }
  });
}

const isEntryPoint = process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
if (isEntryPoint) {
  const port = Number(process.env.PORT || 3000);
  const server = createLocalServer();
  server.on('error', (error) => {
    console.error(`[local-server] 启动失败：${error.message}`);
    process.exitCode = 1;
  });
  server.listen(port, '127.0.0.1', () => {
    const address = server.address();
    console.log(`启名 AI 起名平台（本地预览）→ http://127.0.0.1:${address.port}`);
    console.log('提示：本地预览使用模拟/真实 .env 均在此服务端读取，浏览器拿不到密钥。');
  });
}
