-- 在 Supabase SQL Editor 运行，用于验收正式权限配置。
-- 期望：name_history 的 relrowsecurity = true；anon/authenticated 没有任何表权限；不存在公开策略。

select
  n.nspname as schema_name,
  c.relname as table_name,
  c.relrowsecurity as rls_enabled,
  c.relforcerowsecurity as rls_forced
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname = 'name_history';

select grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name = 'name_history'
  and grantee in ('anon', 'authenticated', 'service_role')
order by grantee, privilege_type;

select policyname, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'public' and tablename = 'name_history';

-- 记录格式抽查（只读）。
select id, left(user_requirement, 24) as requirement_head, model_name,
       char_length(name_result) as result_chars, created_at
from public.name_history
order by created_at desc
limit 10;
