-- Откат миграции 20270116000000_mcp_agent. Не миграция: применяется вручную, и только вместе с выключением
-- OAuth-сервера и удалением функции mcp — без этих правил агент получит все права вошедшего человека.
--   supabase db query --remote --file supabase/rollback/20270116000000_mcp_agent.sql
--   supabase migration repair --remote --status reverted 20270116000000
begin;

do $$
declare
  t record;
begin
  for t in select tablename from pg_catalog.pg_tables where schemaname = 'public' loop
    execute format('drop trigger if exists agent_guard on public.%I', t.tablename);
  end loop;
end $$;

drop trigger agent_drafts on public.courses;
drop trigger agent_drafts on public.lessons;
drop trigger agent_source on public.course_enrollments;
drop trigger agent_source on public.stream_members;
drop trigger agent_source on public.access_events;

drop policy agent_hidden on public.school_secrets;
drop policy agent_hidden on public.school_api_keys;
drop policy agent_hidden on public.lesson_videos;
drop policy agent_hidden on public.exercise_contents;
drop policy agent_hidden on public.login_events;
drop policy agent_hidden on public.plan_payments;
drop policy agent_hidden on storage.objects;

create or replace function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.platform_admins a where a.user_id = (select auth.uid()));
$$;

drop function private.guard_agent();
drop function private.guard_agent_drafts();
drop function private.mark_agent_source();
drop function private.is_agent();

commit;
