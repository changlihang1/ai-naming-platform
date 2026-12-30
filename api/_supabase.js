import { createClient } from '@supabase/supabase-js';

/**
 * 历史记录只在服务端读写。
 * 正式上线：配置仅存于 Vercel 服务端的 SUPABASE_SERVICE_ROLE_KEY，RLS 对 anon/authenticated 全部拒绝。
 * 也兼容文档里的调试写法：只配置 SUPABASE_ANON_KEY，此时数据库需临时采用调试策略（不推荐上线）。
 */
export function getHistoryClient(env = process.env) {
  const url = env.SUPABASE_URL?.trim();
  const anonKey = env.SUPABASE_ANON_KEY?.trim();
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const key = serviceKey || anonKey;
  if (!url || !key) return null;

  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { 'X-Client-Info': 'ai-naming-platform/1.0' } },
  });
  return { client, privileged: Boolean(serviceKey) };
}

export async function saveNameHistory({ requirement, result, modelName }, env = process.env) {
  const handle = getHistoryClient(env);
  if (!handle) return { saved: false, reason: 'history_not_configured' };

  try {
    const { error } = await handle.client.from('name_history').insert({
      user_requirement: requirement,
      name_result: result,
      model_name: modelName,
    });
    if (error) {
      console.error('[supabase] name_history insert failed:', error.code || 'unknown', error.message);
      return { saved: false, reason: 'history_write_failed' };
    }
    return { saved: true };
  } catch (error) {
    console.error('[supabase] name_history insert threw:', error?.message || 'unknown');
    return { saved: false, reason: 'history_write_failed' };
  }
}
