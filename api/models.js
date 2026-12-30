import { listPublicModels, modelConfigMap } from './_config.js';
import { sendJson } from './_http.js';
import { isDemoMode } from './_demo.js';

/** GET /api/models：页面只拿到模型名称、模型 ID 与是否已就绪，拿不到任何密钥。 */
export default function handler(req, res) {
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: '只支持 GET 请求' }, { Allow: 'GET' });
  }
  const demo = isDemoMode();
  sendJson(res, 200, { models: listPublicModels(modelConfigMap, { demo }), ...(demo ? { demo: true } : {}) });
}
