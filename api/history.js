import { getHistoryClient } from './_supabase.js';
import { sendJson } from './_http.js';
import { demoHistory, isDemoMode } from './_demo.js';

/** GET /api/history?limit=8：按时间倒序返回最近的起名记录。 */
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: '只支持 GET 请求' }, { Allow: 'GET' });
  }

  // 公开演示模式只返回内置示例档案；不读取、不写入真实 Supabase。
  if (isDemoMode()) return sendJson(res, 200, { items: demoHistory(), enabled: true, demo: true });

  const handle = getHistoryClient();
  if (!handle) return sendJson(res, 200, { items: [], enabled: false });

  const rawLimit = Number.parseInt(new URL(req.url, 'http://localhost').searchParams.get('limit') ?? '8', 10);
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 20) : 8;
  try {
    const { data, error } = await handle.client
      .from('name_history')
      .select('id,user_requirement,name_result,model_name,created_at')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) {
      console.error('[supabase] name_history select failed:', error.code || 'unknown', error.message);
      return sendJson(res, 503, { error: '历史记录读取失败，请稍后重试', items: [], enabled: true });
    }
    return sendJson(res, 200, { items: data ?? [], enabled: true });
  } catch (error) {
    console.error('[supabase] name_history select threw:', error?.message || 'unknown');
    return sendJson(res, 503, { error: '历史记录读取失败，请稍后重试', items: [], enabled: true });
  }
}
