-- Wholesale Family: explicit privileges for the server-only device-link function.
-- Run after migrations 001-004. Safe to rerun; no records are changed.
-- BYPASSRLS does not supply SQL table privileges. Do not grant these to
-- anon/authenticated and never put a service-role key in a client app.
begin;
grant usage on schema public to service_role;
grant select on table public.shop_state to service_role;
grant select, insert on table public.shop_members to service_role;
grant insert on table public.device_invites to service_role;
commit;

-- Admin-only, read-only diagnostic. It reveals booleans, not keys or records.
create or replace function public.device_link_health()returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if not public.device_allowed() or not exists(select 1 from public.shop_members where user_id=auth.uid()and role='admin')then raise exception 'Admin only';end if;
 return jsonb_build_object(
 'read_shared_shop',has_table_privilege('service_role','public.shop_state','SELECT'),
 'read_member_links',has_table_privilege('service_role','public.shop_members','SELECT'),
 'create_member_links',has_table_privilege('service_role','public.shop_members','INSERT'),
 'create_invitations',has_table_privilege('service_role','public.device_invites','INSERT'));
end;$$;
revoke all on function public.device_link_health() from public,anon;
grant execute on function public.device_link_health() to authenticated;
