# Supabase 配置说明

## 正式上线（课程报告要求的配置）

1. 在 Supabase 新建项目（建议选择离用户近的区域），进入 **SQL Editor**。
2. 新建查询，粘贴并执行 [`schema.sql`](./schema.sql)。
3. 运行 [`verify.sql`](./verify.sql) 验收：`rls_enabled` 应为 `true`，`anon` 与 `authenticated` 没有任何表权限，策略列表为空。
4. 打开 **Project Settings → API Keys**：
   - `SUPABASE_URL` 填项目 URL；
   - `SUPABASE_ANON_KEY` 填 anon / publishable key（前端约束用；本项目前端不直连数据库，也可不配置）；
   - `SUPABASE_SERVICE_ROLE_KEY` 填 **service_role / secret key**。
5. 只把这三个值填入 **本机 `.env`** 与 **Vercel Project Settings → Environment Variables**，然后重新部署。`service_role` 只能进入 Vercel 服务端函数的环境变量，绝不能写入 `index.html`、任何 `NEXT_PUBLIC_`/`VITE_` 变量或提交到 Git。

本项目的请求链路是：浏览器 → `/api/history` 或 `/api/name`（Vercel 服务端）→ Supabase。服务端用 `SUPABASE_SERVICE_ROLE_KEY` 写入/读取；浏览器只得到 JSON 中的历史字段，不会得到任何 key。`name_history` 表对 `anon`、`authenticated` 全部拒绝，所以即便有人用浏览器里的 anon key 直接发请求也无法读写。

## 为什么不能只“关闭 RLS”就上线

anon key 是可公开的客户端密钥。若为了调试执行 `alter table ... disable row level security`，或者给 `anon` 建 `using (true)` 的 select / insert 策略，任何拿到 anon key 的人都可以读取全部起名历史，甚至批量插入垃圾数据、消耗额度。因此这里把 RLS 保持开启、不给公开角色任何策略或表权限，写入只经过带服务端校验的 Vercel API。

## 本地调试时的替代方案（不用于上线）

作业文档说“调试时可以临时关闭 RLS”。为了和文档的调试路径对照，确实可以在**仅自己可见的临时项目**里短暂使用 anon key，但必须在报告和上线检查表中标记为不安全。如果坚持这样做，等价的最小调试放行应只给 `anon` 所需的 `select` / `insert`，不要给 `update` / `delete`；上线前必须恢复正式配置：执行 `schema.sql` 的 `alter table ... enable row level security` 与 `revoke all ... from anon, authenticated`，并删除所有给 `anon` 的策略。

本项目已采用的正式方案不需要关闭 RLS，也不依赖给 anon 放权。
