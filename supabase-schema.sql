--FRESH empty project only:001–010. Existing shops use the matching UPDATE bundle.

-- Wholesale pilot schema v1.1. Run once in a NEW Supabase project.
-- Do not use the earlier destructive auto_archive_old_data function.
-- Shared JSON snapshot is a small-shop pilot design, not a high-volume ERP schema.
create extension if not exists pgcrypto;
create table if not exists public.shops(id uuid primary key default gen_random_uuid(), name text not null);
create table if not exists public.shop_members(
 user_id uuid primary key references auth.users(id) on delete cascade,
 shop_id uuid not null references public.shops(id),
 owner_id text not null check(owner_id in ('o1','o2','o3')),
 role text not null check(role in ('owner','admin')),
 unique(shop_id,owner_id)
);
create table if not exists public.shop_state(
 shop_id uuid primary key references public.shops(id),
 revision bigint not null default 0,
 data jsonb,
 updated_at timestamptz default now()
);
create table if not exists public.shop_audit(
 id bigint generated always as identity primary key,
 shop_id uuid not null references public.shops(id),
 user_id uuid not null, owner_id text not null,
 revision bigint not null, at timestamptz not null default now()
);
alter table public.shops enable row level security;
alter table public.shop_members enable row level security;
alter table public.shop_state enable row level security;
alter table public.shop_audit enable row level security;
drop policy if exists own_membership on public.shop_members;
create policy own_membership on public.shop_members for select to authenticated using(user_id=auth.uid());
drop policy if exists member_shops on public.shops;
create policy member_shops on public.shops for select to authenticated using(id in(select shop_id from public.shop_members where user_id=auth.uid()));
drop policy if exists member_state on public.shop_state;
create policy member_state on public.shop_state for select to authenticated using(shop_id in(select shop_id from public.shop_members where user_id=auth.uid()));
drop policy if exists member_audit on public.shop_audit;
create policy member_audit on public.shop_audit for select to authenticated using(shop_id in(select shop_id from public.shop_members where user_id=auth.uid()));
revoke all on public.shops,public.shop_members,public.shop_state,public.shop_audit from anon,authenticated;
grant select on public.shops,public.shop_members,public.shop_state,public.shop_audit to authenticated;

create or replace function public.save_shop_state(p_expected bigint,p_data jsonb) returns bigint
language plpgsql security definer set search_path=public,pg_temp as $$
declare m public.shop_members; s public.shop_state; k text; e jsonb; oldrow jsonb; source jsonb;
begin
 select * into m from public.shop_members where user_id=auth.uid();
 if not found then raise exception 'FORBIDDEN'; end if;
 select * into s from public.shop_state where shop_id=m.shop_id for update;
 if not found then raise exception 'Shop missing';end if;
 if s.revision<>p_expected then raise exception 'CONFLICT: refresh cloud before retrying';end if;
 if s.data is null and m.role<>'admin' then raise exception 'Admin must initialize shop';end if;
 if pg_column_size(p_data)>8000000 then raise exception 'Snapshot too large; store bills in Storage';end if;
 if jsonb_typeof(p_data->'business') is distinct from 'object' then raise exception 'Business required';end if;
 foreach k in array array['owners','products','vendors','customers','purchases','orders','payments','expenses','deliveries','reminders','documents','activity','notifications','monthlySummaries','inventoryMovements','villages'] loop
  if jsonb_typeof(p_data->k) is distinct from 'array' then raise exception 'Invalid array: %',k;end if;
 end loop;
 if jsonb_array_length(p_data->'owners')<>3 then raise exception 'Three owners required';end if;
 if m.role<>'admin' and (s.data->'owners' is distinct from p_data->'owners' or s.data->'business' is distinct from p_data->'business') then raise exception 'Admin-only settings';end if;
 foreach k in array array['payments','expenses'] loop
  for e in select * from jsonb_array_elements(p_data->k) loop
   if jsonb_typeof(e->'amount') is distinct from 'number' or (e->>'amount')::numeric <= 0 then raise exception 'Invalid amount';end if;
  end loop;
 end loop;
 for e in select * from jsonb_array_elements(p_data->'purchases') loop
  foreach k in array array['boxes','weightPerBox','ratePerKg','totalWeight','totalAmount'] loop
   if jsonb_typeof(e->k) is distinct from 'number' or (e->>k)::numeric<=0 then raise exception 'Invalid purchase field: %',k;end if;
  end loop;
  if round((e->>'boxes')::numeric*(e->>'weightPerBox')::numeric,2)<>(e->>'totalWeight')::numeric or round((e->>'totalWeight')::numeric*(e->>'ratePerKg')::numeric,2)+coalesce((e->>'taxAmount')::numeric,0)<>(e->>'totalAmount')::numeric then raise exception 'Purchase totals mismatch';end if;
  if not exists(select 1 from jsonb_array_elements(p_data->'vendors') v where v->>'id'=e->>'vendorId') or not exists(select 1 from jsonb_array_elements(p_data->'products') v where v->>'id'=e->>'productId') then raise exception 'Purchase reference missing';end if;
 end loop;
 for e in select * from jsonb_array_elements(p_data->'orders') loop
  foreach k in array array['quantity','rate','totalAmount'] loop
   if jsonb_typeof(e->k) is distinct from 'number' or (e->>k)::numeric<=0 then raise exception 'Invalid order field';end if;
  end loop;
  if round((e->>'quantity')::numeric*(e->>'rate')::numeric,2)+coalesce((e->>'taxAmount')::numeric,0)<>(e->>'totalAmount')::numeric then raise exception 'Order totals mismatch';end if;
  if not exists(select 1 from jsonb_array_elements(p_data->'customers') v where v->>'id'=e->>'customerId') or not exists(select 1 from jsonb_array_elements(p_data->'products') v where v->>'id'=e->>'productId') then raise exception 'Order reference missing';end if;
 end loop;
 for e in select * from jsonb_array_elements(p_data->'payments') loop
  if e->>'partyType'='vendor' then
   if not exists(select 1 from jsonb_array_elements(p_data->'vendors')v where v->>'id'=e->>'partyId') then raise exception 'Payment vendor missing';end if;
  elsif e->>'partyType'='customer' then
   if not exists(select 1 from jsonb_array_elements(p_data->'customers')v where v->>'id'=e->>'partyId') then raise exception 'Payment customer missing';end if;
  else raise exception 'Payment party type missing';end if;
 end loop;
 -- Append-only financial history for ordinary owners; admin restores remain explicit.
 if m.role<>'admin' and s.data is not null then
  foreach k in array array['purchases','payments','expenses','inventoryMovements','returns','refunds'] loop
   for oldrow in select * from jsonb_array_elements(coalesce(s.data->k,'[]'::jsonb)) loop
    if not exists(select 1 from jsonb_array_elements(coalesce(p_data->k,'[]'::jsonb))n where n->>'id'=oldrow->>'id' and n=oldrow)then raise exception 'Financial history immutable; use return/refund/correction';end if;
   end loop;
  end loop;
  for oldrow in select * from jsonb_array_elements(s.data->'orders')loop
   select n into e from jsonb_array_elements(p_data->'orders')n where n->>'id'=oldrow->>'id';
   if e is null or (e-'status')<>(oldrow-'status') or (oldrow->>'status' in('delivered','cancelled') and e<>oldrow)then raise exception 'Order financial values immutable';end if;
  end loop;
 end if;
 foreach k in array array['returns','refunds']loop
  if p_data ? k and jsonb_typeof(p_data->k)<>'array' then raise exception 'Invalid correction array';end if;
  for e in select * from jsonb_array_elements(coalesce(p_data->k,'[]'::jsonb)) loop
   if jsonb_typeof(e->'amount') is distinct from 'number' or (e->>'amount')::numeric<=0 then raise exception 'Invalid correction amount';end if;
   if k='returns' then
    if jsonb_typeof(e->'quantity') is distinct from 'number' or (e->>'quantity')::numeric<=0 then raise exception 'Invalid return quantity';end if;
    if e->>'kind' not in('purchase','order')then raise exception 'Invalid return kind';end if;
    select n into source from jsonb_array_elements(p_data->case when e->>'kind'='purchase' then 'purchases' else 'orders' end)n where n->>'id'=e->>'sourceId';
    if source is null then raise exception 'Return source missing';end if;
    if (select sum((n->>'quantity')::numeric) from jsonb_array_elements(p_data->'returns')n where n->>'sourceId'=e->>'sourceId' and n->>'kind'=e->>'kind')>coalesce((source->>'totalWeight')::numeric,(source->>'quantity')::numeric) then raise exception 'Excess return quantity';end if;
    if (select sum((n->>'amount')::numeric) from jsonb_array_elements(p_data->'returns')n where n->>'sourceId'=e->>'sourceId' and n->>'kind'=e->>'kind')>(source->>'totalAmount')::numeric then raise exception 'Excess return credit';end if;
   end if;
  end loop;
 end loop;
 -- Stock validation includes reservations and return movements, so concurrent saves cannot overdraw.
 for e in select jsonb_build_object('productId',x->>'productId','total',sum(case when x->>'type' in ('purchase_in','return_in','adjust') then (x->>'qtyKg')::numeric when x->>'type' in ('delivery_out','damage_out') then -(x->>'qtyKg')::numeric else 0 end),'reserved',sum(case when x->>'type'='order_reserve' then (x->>'qtyKg')::numeric when x->>'type' in ('delivery_out','cancel_release') then -(x->>'qtyKg')::numeric else 0 end)) from jsonb_array_elements(p_data->'inventoryMovements')x group by x->>'productId' loop
  if (e->>'total')::numeric < -0.001 or (e->>'reserved')::numeric < -0.001 or (e->>'total')::numeric<(e->>'reserved')::numeric-0.001 then raise exception 'Insufficient stock/reservation mismatch';end if;
 end loop;
 update public.shop_state set data=p_data,revision=revision+1,updated_at=now() where shop_id=m.shop_id returning revision into p_expected;
 insert into public.shop_audit(shop_id,user_id,owner_id,revision)values(m.shop_id,auth.uid(),m.owner_id,p_expected);
 return p_expected;
end;$$;
revoke all on function public.save_shop_state(bigint,jsonb) from public,anon;
grant execute on function public.save_shop_state(bigint,jsonb) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('bills','bills',false,1048576,array['image/jpeg','image/png','application/pdf']) on conflict(id) do nothing;
drop policy if exists read_shop_bills on storage.objects;
create policy read_shop_bills on storage.objects for select to authenticated using(bucket_id='bills' and (storage.foldername(name))[1] in(select shop_id::text from public.shop_members where user_id=auth.uid()));
drop policy if exists upload_shop_bills on storage.objects;
create policy upload_shop_bills on storage.objects for insert to authenticated with check(bucket_id='bills' and (storage.foldername(name))[1] in(select shop_id::text from public.shop_members where user_id=auth.uid()));
-- No public URLs, no client deletion, no scheduled transaction pruning.
-- Provision shop + memberships using the Supabase SQL Editor as described in the guide.

create table if not exists public.ai_daily_usage(user_id uuid references auth.users(id) on delete cascade,day date default current_date,calls int not null default 0,primary key(user_id,day));
alter table public.ai_daily_usage enable row level security;
revoke all on public.ai_daily_usage from anon,authenticated;
create or replace function public.claim_ai_call()returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare n int;
begin
 if not exists(select 1 from public.shop_members where user_id=auth.uid())then raise exception 'FORBIDDEN';end if;
 insert into public.ai_daily_usage(user_id,day,calls)values(auth.uid(),current_date,1)
 on conflict(user_id,day)do update set calls=ai_daily_usage.calls+1 where ai_daily_usage.calls<100 returning calls into n;
 return n is not null;
end;$$;
revoke all on function public.claim_ai_call() from public,anon;
grant execute on function public.claim_ai_call() to authenticated;


-- Enable authenticated RLS-filtered Realtime invalidation. REST polling remains fallback.
-- On hosted Supabase the publication normally exists. SQL engine tests can skip this migration.
alter table public.shop_state replica identity full;
do $$begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='shop_state')then
  alter publication supabase_realtime add table public.shop_state;
 end if;
end $$;


-- v2.1: Admin review of correction requests is enforced server-side as well as in UI.
-- No financial rows are changed by this migration. Safe to rerun.
create or replace function public.guard_correction_review() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
declare m public.shop_members; e jsonb; oldrow jsonb;
begin
 select * into m from public.shop_members where user_id=auth.uid() and shop_id=new.shop_id;
 -- SQL maintenance/service operations are not profile selection; RPC itself requires membership.
 if not found or m.role='admin' then return new;end if;
 for oldrow in select * from jsonb_array_elements(coalesce(old.data->'reminders','[]'::jsonb)) where jsonb_typeof(value->'correction')='object' loop
  if not exists(select 1 from jsonb_array_elements(coalesce(new.data->'reminders','[]'::jsonb)) n where n->>'id'=oldrow->>'id' and n=oldrow)then
   raise exception 'Admin correction review required; requests cannot be changed or deleted by members';
  end if;
 end loop;
 for e in select * from jsonb_array_elements(coalesce(new.data->'reminders','[]'::jsonb)) where jsonb_typeof(value->'correction')='object' loop
  if not exists(select 1 from jsonb_array_elements(coalesce(old.data->'reminders','[]'::jsonb))n where n->>'id'=e->>'id') then
   if e->>'status' is distinct from 'pending' or e->>'createdBy' is distinct from m.owner_id or e ? 'resolvedBy' or e ? 'resolution' then
    raise exception 'New correction must be pending and attributed to authenticated member';
   end if;
  end if;
 end loop;
 return new;
end;$$;
revoke all on function public.guard_correction_review() from public;
drop trigger if exists guard_correction_review on public.shop_state;
create trigger guard_correction_review before update on public.shop_state for each row execute function public.guard_correction_review();


-- Wholesale Family 3: non-destructive profiles, private preferences and registered devices.
-- Run AFTER 001, 002 and 003. No existing profile IDs or financial records are replaced.
alter table public.shop_members drop constraint if exists shop_members_owner_id_check;
create table if not exists public.member_preferences(
 shop_id uuid not null references public.shops(id),owner_id text not null,
 prefs jsonb not null default '{}'::jsonb,revision bigint not null default 0,
 admin_changed_at timestamptz,updated_at timestamptz not null default now(),
 primary key(shop_id,owner_id)
);
create table if not exists public.connected_devices(
 id uuid primary key,shop_id uuid not null references public.shops(id),user_id uuid not null references auth.users(id),
 owner_id text not null,session_id uuid not null unique,name text not null,platform text not null,
 model text, last_seen timestamptz not null default now(),sync_status text not null default 'connected',
 revoked boolean not null default false,overrides jsonb not null default '{}'::jsonb
);
create table if not exists public.device_invites(
 token_hash text primary key,shop_id uuid not null references public.shops(id),user_id uuid not null references auth.users(id),
 expires_at timestamptz not null default now()+interval '15 minutes'
);
alter table public.member_preferences enable row level security;
alter table public.connected_devices enable row level security;
alter table public.device_invites enable row level security;
revoke all on public.member_preferences,public.connected_devices,public.device_invites from anon,authenticated;
grant select on public.member_preferences,public.connected_devices to authenticated;

create or replace function public.device_allowed() returns boolean
language plpgsql stable security definer set search_path=public,pg_temp as $$
declare m public.shop_members;sid text;d public.connected_devices;
begin
 select * into m from public.shop_members where user_id=auth.uid();if not found then return false;end if;
 if exists(select 1 from public.shop_state s,jsonb_array_elements(coalesce(s.data->'owners','[]'::jsonb)) p where s.shop_id=m.shop_id and p->>'id'=m.owner_id and coalesce((p->>'archived')::boolean,false))then return false;end if;
 sid:=coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb->>'session_id';
 if sid is null then return true;end if; -- Legacy sessions can enroll without losing access.
 select * into d from public.connected_devices where session_id=sid::uuid;
 if found then return not d.revoked and d.user_id=auth.uid();end if;return true;
end;$$;
revoke all on function public.device_allowed() from public;
grant execute on function public.device_allowed() to authenticated;

drop policy if exists own_preferences on public.member_preferences;
create policy own_preferences on public.member_preferences for select to authenticated using(public.device_allowed() and exists(select 1 from public.shop_members m where m.user_id=auth.uid() and m.shop_id=member_preferences.shop_id and (m.owner_id=member_preferences.owner_id or m.role='admin')));
drop policy if exists own_devices on public.connected_devices;
create policy own_devices on public.connected_devices for select to authenticated using(public.device_allowed() and exists(select 1 from public.shop_members m where m.user_id=auth.uid() and m.shop_id=connected_devices.shop_id and (m.owner_id=connected_devices.owner_id or m.role='admin')));

create or replace function public.register_device(p_id uuid,p_name text,p_platform text,p_model text default null,p_status text default 'connected') returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare m public.shop_members;sid uuid;
begin
 if not public.device_allowed() then raise exception 'Device access revoked';end if;
 select * into m from public.shop_members where user_id=auth.uid();if not found then raise exception 'FORBIDDEN';end if;
 sid:=(coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb->>'session_id')::uuid;
 if sid is null then raise exception 'A real authenticated session is required for device enrollment';end if;
 if exists(select 1 from public.connected_devices where id=p_id and user_id<>auth.uid()) then raise exception 'Device belongs to another member';end if;
 if exists(select 1 from public.connected_devices where id=p_id and session_id<>sid)then raise exception 'Use a new device enrollment for a new session';end if;
 if exists(select 1 from public.connected_devices where session_id=sid and revoked) then raise exception 'Device access revoked';end if;
 insert into public.connected_devices(id,shop_id,user_id,owner_id,session_id,name,platform,model,sync_status)
 values(p_id,m.shop_id,auth.uid(),m.owner_id,sid,left(coalesce(nullif(p_name,''),'Unnamed device'),100),left(p_platform,30),left(p_model,100),left(p_status,160))
 on conflict(id)do update set last_seen=now(),sync_status=excluded.sync_status,session_id=excluded.session_id where not connected_devices.revoked;
end;$$;

create or replace function public.save_member_preferences(p_owner text,p_expected bigint,p_patch jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare m public.shop_members;r public.member_preferences;k text;w jsonb;seen text[]:='{}';
begin
 if not public.device_allowed() then raise exception 'Device access revoked';end if;
 select * into m from public.shop_members where user_id=auth.uid();if not found or (m.role<>'admin' and m.owner_id<>p_owner)then raise exception 'FORBIDDEN';end if;
 if not exists(select 1 from public.shop_state s,jsonb_array_elements(s.data->'owners')o where s.shop_id=m.shop_id and o->>'id'=p_owner and not coalesce((o->>'archived')::boolean,false))then raise exception 'Profile missing or archived';end if;
 if jsonb_typeof(p_patch)<>'object' or pg_column_size(p_patch)>16000 then raise exception 'Invalid preferences';end if;
 for k in select jsonb_object_keys(p_patch)loop
  if jsonb_typeof(p_patch->k)='null' then raise exception 'Invalid null preference';end if;
  if k not in('lang','dashboard','pins','theme','dark','accent','glass')then raise exception 'Unknown preference';end if;
  if m.role<>'admin' and k in('theme','dark','accent','glass')then raise exception 'Only Admin changes appearance';end if;
 end loop;
 if p_patch ? 'lang' and p_patch->>'lang' not in('en','te','mix')then raise exception 'Invalid language';end if;
 if p_patch ? 'theme' and p_patch->>'theme' not in('glass','ember','teal','classic')then raise exception 'Invalid theme';end if;
 if p_patch ? 'dark' and jsonb_typeof(p_patch->'dark')<>'boolean'then raise exception 'Invalid appearance';end if;
 if p_patch ? 'accent' and p_patch->>'accent' !~ '^#[0-9A-Fa-f]{6}$'then raise exception 'Invalid accent';end if;
 if p_patch ? 'glass' and (jsonb_typeof(p_patch->'glass')<>'number' or (p_patch->>'glass')::numeric not between 0 and 100)then raise exception 'Invalid glass intensity';end if;
 if p_patch ? 'dashboard' then
  if jsonb_typeof(p_patch->'dashboard')<>'array' or jsonb_array_length(p_patch->'dashboard')>7 then raise exception 'Invalid dashboard';end if;
  for w in select * from jsonb_array_elements(p_patch->'dashboard')loop
   if w->>'id' not in('briefing','totals','stock','deliveries','tasks','activity','chart') or w->>'id'=any(seen) or w->>'size' not in('small','medium','wide') or not(w?'id' and w?'size')then raise exception 'Invalid widget';end if;seen:=array_append(seen,w->>'id');
  end loop;
 end if;
 if p_patch ? 'pins' and (jsonb_typeof(p_patch->'pins')<>'array' or jsonb_array_length(p_patch->'pins')>15)then raise exception 'Invalid tabs';end if;
 insert into public.member_preferences(shop_id,owner_id)values(m.shop_id,p_owner)on conflict do nothing;
 select * into r from public.member_preferences where shop_id=m.shop_id and owner_id=p_owner for update;
 if r.revision<>p_expected then raise exception 'PREFERENCE_CONFLICT: reload before saving';end if;
 update public.member_preferences set prefs=prefs||p_patch,revision=revision+1,updated_at=now(),admin_changed_at=case when m.role='admin' then now() else admin_changed_at end where shop_id=m.shop_id and owner_id=p_owner returning * into r;
 return to_jsonb(r);
end;$$;

create or replace function public.manage_device(p_id uuid,p_revoke boolean default false,p_overrides jsonb default '{}'::jsonb) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare m public.shop_members;k text;
begin
 if not public.device_allowed()then raise exception 'Device access revoked';end if;
 select * into m from public.shop_members where user_id=auth.uid();if not found or m.role<>'admin' then raise exception 'Admin only';end if;
 if jsonb_typeof(p_overrides)<>'object' or pg_column_size(p_overrides)>2000 then raise exception 'Invalid device settings';end if;
 for k in select jsonb_object_keys(p_overrides)loop if k not in('theme','dark','accent','glass')then raise exception 'Only device appearance overrides are supported';end if;end loop;
 if p_overrides ? 'theme' and p_overrides->>'theme' not in('glass','ember','teal','classic')then raise exception 'Invalid theme';end if;
 if p_overrides ? 'dark' and jsonb_typeof(p_overrides->'dark')<>'boolean'then raise exception 'Invalid appearance';end if;
 if p_overrides ? 'accent' and p_overrides->>'accent' !~ '^#[0-9A-Fa-f]{6}$'then raise exception 'Invalid accent';end if;
 if p_overrides ? 'glass' and (jsonb_typeof(p_overrides->'glass')<>'number' or (p_overrides->>'glass')::numeric not between 0 and 100)then raise exception 'Invalid glass intensity';end if;
 update public.connected_devices set revoked=p_revoke,overrides=p_overrides where id=p_id and shop_id=m.shop_id;
 if not found then raise exception 'Device missing';end if;
end;$$;

-- Atomic one-use redemption; only the Edge Function's service role may call this.
create or replace function public.claim_device_invite(p_hash text)returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.device_invites;
begin delete from public.device_invites where token_hash=p_hash and expires_at>now()returning * into r;if not found then raise exception 'Link expired or already used';end if;return to_jsonb(r);end;$$;
revoke all on function public.claim_device_invite(text) from public,anon,authenticated;
grant execute on function public.claim_device_invite(text) to service_role;
revoke all on function public.register_device(uuid,text,text,text,text),public.save_member_preferences(text,bigint,jsonb),public.manage_device(uuid,boolean,jsonb) from public;
grant execute on function public.register_device(uuid,text,text,text,text),public.save_member_preferences(text,bigint,jsonb),public.manage_device(uuid,boolean,jsonb) to authenticated;

create or replace function public.save_shop_state(p_expected bigint,p_data jsonb) returns bigint
language plpgsql security definer set search_path=public,pg_temp as $$
declare m public.shop_members; s public.shop_state; k text; e jsonb; oldrow jsonb; source jsonb;
begin
 if not public.device_allowed()then raise exception 'Device access revoked';end if;
 select * into m from public.shop_members where user_id=auth.uid();
 if not found then raise exception 'FORBIDDEN'; end if;
 select * into s from public.shop_state where shop_id=m.shop_id for update;
 if not found then raise exception 'Shop missing';end if;
 if s.revision<>p_expected then raise exception 'CONFLICT: refresh cloud before retrying';end if;
 if s.data is null and m.role<>'admin' then raise exception 'Admin must initialize shop';end if;
 if pg_column_size(p_data)>8000000 then raise exception 'Snapshot too large; store bills in Storage';end if;
 if jsonb_typeof(p_data->'business') is distinct from 'object' then raise exception 'Business required';end if;
 foreach k in array array['owners','products','vendors','customers','purchases','orders','payments','expenses','deliveries','reminders','documents','activity','notifications','monthlySummaries','inventoryMovements','villages'] loop
  if jsonb_typeof(p_data->k) is distinct from 'array' then raise exception 'Invalid array: %',k;end if;
 end loop;
 if jsonb_array_length(p_data->'owners')<1 or jsonb_array_length(p_data->'owners')>50 or not exists(select 1 from jsonb_array_elements(p_data->'owners')o where o->>'role'='admin' and not coalesce((o->>'archived')::boolean,false))then raise exception 'Keep an active Admin; maximum 50 profiles';end if;
 if s.data is not null and exists(select 1 from jsonb_array_elements(s.data->'owners')o where not exists(select 1 from jsonb_array_elements(p_data->'owners')n where n->>'id'=o->>'id'))then raise exception 'Archive profiles; never remove historical identities';end if;
 if exists(select 1 from jsonb_array_elements(p_data->'owners')o where o->>'id' is null or o->>'id' !~ '^[a-zA-Z0-9_-]+$' or o->>'role' not in('owner','admin'))or (select count(distinct o->>'id')from jsonb_array_elements(p_data->'owners')o)<>jsonb_array_length(p_data->'owners')then raise exception 'Invalid or duplicate profile';end if;
 if m.role<>'admin' and (s.data->'owners' is distinct from p_data->'owners' or s.data->'business' is distinct from p_data->'business') then raise exception 'Admin-only settings';end if;
 foreach k in array array['payments','expenses'] loop
  for e in select * from jsonb_array_elements(p_data->k) loop
   if jsonb_typeof(e->'amount') is distinct from 'number' or (e->>'amount')::numeric <= 0 then raise exception 'Invalid amount';end if;
  end loop;
 end loop;
 for e in select * from jsonb_array_elements(p_data->'purchases') loop
  foreach k in array array['boxes','weightPerBox','ratePerKg','totalWeight','totalAmount'] loop
   if jsonb_typeof(e->k) is distinct from 'number' or (e->>k)::numeric<=0 then raise exception 'Invalid purchase field: %',k;end if;
  end loop;
  if round((e->>'boxes')::numeric*(e->>'weightPerBox')::numeric,2)<>(e->>'totalWeight')::numeric or round((e->>'totalWeight')::numeric*(e->>'ratePerKg')::numeric,2)+coalesce((e->>'taxAmount')::numeric,0)<>(e->>'totalAmount')::numeric then raise exception 'Purchase totals mismatch';end if;
  if not exists(select 1 from jsonb_array_elements(p_data->'vendors') v where v->>'id'=e->>'vendorId') or not exists(select 1 from jsonb_array_elements(p_data->'products') v where v->>'id'=e->>'productId') then raise exception 'Purchase reference missing';end if;
 end loop;
 for e in select * from jsonb_array_elements(p_data->'orders') loop
  foreach k in array array['quantity','rate','totalAmount'] loop
   if jsonb_typeof(e->k) is distinct from 'number' or (e->>k)::numeric<=0 then raise exception 'Invalid order field';end if;
  end loop;
  if round((e->>'quantity')::numeric*(e->>'rate')::numeric,2)+coalesce((e->>'taxAmount')::numeric,0)<>(e->>'totalAmount')::numeric then raise exception 'Order totals mismatch';end if;
  if not exists(select 1 from jsonb_array_elements(p_data->'customers') v where v->>'id'=e->>'customerId') or not exists(select 1 from jsonb_array_elements(p_data->'products') v where v->>'id'=e->>'productId') then raise exception 'Order reference missing';end if;
 end loop;
 for e in select * from jsonb_array_elements(p_data->'payments') loop
  if e->>'partyType'='vendor' then
   if not exists(select 1 from jsonb_array_elements(p_data->'vendors')v where v->>'id'=e->>'partyId') then raise exception 'Payment vendor missing';end if;
  elsif e->>'partyType'='customer' then
   if not exists(select 1 from jsonb_array_elements(p_data->'customers')v where v->>'id'=e->>'partyId') then raise exception 'Payment customer missing';end if;
  else raise exception 'Payment party type missing';end if;
 end loop;
 -- Append-only financial history for ordinary owners; admin restores remain explicit.
 if m.role<>'admin' and s.data is not null then
  foreach k in array array['purchases','payments','expenses','inventoryMovements','returns','refunds'] loop
   for oldrow in select * from jsonb_array_elements(coalesce(s.data->k,'[]'::jsonb)) loop
    if not exists(select 1 from jsonb_array_elements(coalesce(p_data->k,'[]'::jsonb))n where n->>'id'=oldrow->>'id' and n=oldrow)then raise exception 'Financial history immutable; use return/refund/correction';end if;
   end loop;
  end loop;
  for oldrow in select * from jsonb_array_elements(s.data->'orders')loop
   select n into e from jsonb_array_elements(p_data->'orders')n where n->>'id'=oldrow->>'id';
   if e is null or (e-'status')<>(oldrow-'status') or (oldrow->>'status' in('delivered','cancelled') and e<>oldrow)then raise exception 'Order financial values immutable';end if;
  end loop;
 end if;
 foreach k in array array['returns','refunds']loop
  if p_data ? k and jsonb_typeof(p_data->k)<>'array' then raise exception 'Invalid correction array';end if;
  for e in select * from jsonb_array_elements(coalesce(p_data->k,'[]'::jsonb)) loop
   if jsonb_typeof(e->'amount') is distinct from 'number' or (e->>'amount')::numeric<=0 then raise exception 'Invalid correction amount';end if;
   if k='returns' then
    if jsonb_typeof(e->'quantity') is distinct from 'number' or (e->>'quantity')::numeric<=0 then raise exception 'Invalid return quantity';end if;
    if e->>'kind' not in('purchase','order')then raise exception 'Invalid return kind';end if;
    select n into source from jsonb_array_elements(p_data->case when e->>'kind'='purchase' then 'purchases' else 'orders' end)n where n->>'id'=e->>'sourceId';
    if source is null then raise exception 'Return source missing';end if;
    if (select sum((n->>'quantity')::numeric) from jsonb_array_elements(p_data->'returns')n where n->>'sourceId'=e->>'sourceId' and n->>'kind'=e->>'kind')>coalesce((source->>'totalWeight')::numeric,(source->>'quantity')::numeric) then raise exception 'Excess return quantity';end if;
    if (select sum((n->>'amount')::numeric) from jsonb_array_elements(p_data->'returns')n where n->>'sourceId'=e->>'sourceId' and n->>'kind'=e->>'kind')>(source->>'totalAmount')::numeric then raise exception 'Excess return credit';end if;
   end if;
  end loop;
 end loop;
 -- Stock validation includes reservations and return movements, so concurrent saves cannot overdraw.
 for e in select jsonb_build_object('productId',x->>'productId','total',sum(case when x->>'type' in ('purchase_in','return_in','adjust') then (x->>'qtyKg')::numeric when x->>'type' in ('delivery_out','damage_out') then -(x->>'qtyKg')::numeric else 0 end),'reserved',sum(case when x->>'type'='order_reserve' then (x->>'qtyKg')::numeric when x->>'type' in ('delivery_out','cancel_release') then -(x->>'qtyKg')::numeric else 0 end)) from jsonb_array_elements(p_data->'inventoryMovements')x group by x->>'productId' loop
  if (e->>'total')::numeric < -0.001 or (e->>'reserved')::numeric < -0.001 or (e->>'total')::numeric<(e->>'reserved')::numeric-0.001 then raise exception 'Insufficient stock/reservation mismatch';end if;
 end loop;
 update public.shop_state set data=p_data,revision=revision+1,updated_at=now() where shop_id=m.shop_id returning revision into p_expected;
 insert into public.shop_audit(shop_id,user_id,owner_id,revision)values(m.shop_id,auth.uid(),m.owner_id,p_expected);
 return p_expected;
end;$$;
revoke all on function public.save_shop_state(bigint,jsonb) from public,anon;
grant execute on function public.save_shop_state(bigint,jsonb) to authenticated;

drop policy if exists member_state on public.shop_state;
create policy member_state on public.shop_state for select to authenticated using(public.device_allowed() and shop_id in(select shop_id from public.shop_members where user_id=auth.uid()));
drop policy if exists read_shop_bills on storage.objects;
create policy read_shop_bills on storage.objects for select to authenticated using(public.device_allowed() and bucket_id='bills' and (storage.foldername(name))[1] in(select shop_id::text from public.shop_members where user_id=auth.uid()));
drop policy if exists upload_shop_bills on storage.objects;
create policy upload_shop_bills on storage.objects for insert to authenticated with check(public.device_allowed() and bucket_id='bills' and (storage.foldername(name))[1] in(select shop_id::text from public.shop_members where user_id=auth.uid()));

drop policy if exists member_shops on public.shops;
create policy member_shops on public.shops for select to authenticated using(public.device_allowed() and id in(select shop_id from public.shop_members where user_id=auth.uid()));
drop policy if exists member_audit on public.shop_audit;
create policy member_audit on public.shop_audit for select to authenticated using(public.device_allowed() and shop_id in(select shop_id from public.shop_members where user_id=auth.uid()));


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


-- Run after 005. Preserves existing layouts; legacy wide is normalized to large on save.
create or replace function public.save_member_preferences(p_owner text,p_expected bigint,p_patch jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare m public.shop_members;r public.member_preferences;k text;w jsonb;seen text[]:='{}';
begin
 if not public.device_allowed() then raise exception 'Device access revoked';end if;
 select * into m from public.shop_members where user_id=auth.uid();if not found or (m.role<>'admin' and m.owner_id<>p_owner)then raise exception 'FORBIDDEN';end if;
 if not exists(select 1 from public.shop_state s,jsonb_array_elements(s.data->'owners')o where s.shop_id=m.shop_id and o->>'id'=p_owner and not coalesce((o->>'archived')::boolean,false))then raise exception 'Profile missing or archived';end if;
 if jsonb_typeof(p_patch)<>'object' or pg_column_size(p_patch)>16000 then raise exception 'Invalid preferences';end if;
 for k in select jsonb_object_keys(p_patch)loop
  if jsonb_typeof(p_patch->k)='null' then raise exception 'Invalid null preference';end if;
  if k not in('lang','dashboard','pins','theme','dark','accent','glass','themeMode','display','accessibility','homeScreen')then raise exception 'Unknown preference';end if;
  if m.role<>'admin' and k in('theme','dark','accent','glass','themeMode','display')then raise exception 'Only Admin changes appearance';end if;
 end loop;
 if p_patch ? 'lang' and p_patch->>'lang' not in('en','te','mix')then raise exception 'Invalid language';end if;
 if p_patch ? 'theme' and p_patch->>'theme' not in('glass','ember','teal','classic')then raise exception 'Invalid theme';end if;
 if p_patch ? 'dark' and jsonb_typeof(p_patch->'dark')<>'boolean'then raise exception 'Invalid appearance';end if;
 if p_patch ? 'accent' and p_patch->>'accent' !~ '^#[0-9A-Fa-f]{6}$'then raise exception 'Invalid accent';end if;
 if p_patch ? 'glass' and (jsonb_typeof(p_patch->'glass')<>'number' or (p_patch->>'glass')::numeric not between 0 and 100)then raise exception 'Invalid glass intensity';end if;
 if p_patch ? 'dashboard' then
  if jsonb_typeof(p_patch->'dashboard')<>'array' or jsonb_array_length(p_patch->'dashboard')>7 then raise exception 'Invalid dashboard';end if;
  for w in select * from jsonb_array_elements(p_patch->'dashboard')loop
   if w->>'id' not in('briefing','totals','stock','deliveries','tasks','activity','chart') or w->>'id'=any(seen) or w->>'size' not in('small','medium','large','wide') or not(w?'id' and w?'size')then raise exception 'Invalid widget';end if;seen:=array_append(seen,w->>'id');
  end loop;
 end if;
 if p_patch ? 'dashboard' then select jsonb_set(p_patch,'{dashboard}',coalesce(jsonb_agg(case when x->>'size'='wide' then jsonb_set(x,'{size}','"large"')else x end),'[]')) into p_patch from jsonb_array_elements(p_patch->'dashboard')x;end if;
 if p_patch ? 'themeMode' and p_patch->>'themeMode' not in('light','dark','auto')then raise exception 'Invalid theme mode';end if;
 if p_patch ? 'homeScreen' and p_patch->>'homeScreen' not in('dashboard','purchases','orders','ideas','reminders')then raise exception 'Invalid home screen';end if;
 if p_patch ? 'accessibility' then
  if jsonb_typeof(p_patch->'accessibility')<>'object' then raise exception 'Invalid accessibility';end if;
  for k in select jsonb_object_keys(p_patch->'accessibility')loop
   if k not in('fontScale','contrast','reducedMotion') or jsonb_typeof(p_patch->'accessibility'->k)='null' then raise exception 'Invalid accessibility';end if;
   if k='fontScale' then if jsonb_typeof(p_patch->'accessibility'->k)<>'number' or (p_patch->'accessibility'->>k)::numeric not between 1 and 1.4 then raise exception 'Invalid font size';end if;
   elsif jsonb_typeof(p_patch->'accessibility'->k)<>'boolean' then raise exception 'Invalid accessibility';end if;
  end loop;
 end if;
 if p_patch ? 'display' then
  if jsonb_typeof(p_patch->'display')<>'object' then raise exception 'Invalid display';end if;
  for k in select jsonb_object_keys(p_patch->'display')loop
   if k not in('buttons','density','background')or jsonb_typeof(p_patch->'display'->k)<>'string' then raise exception 'Invalid display';end if;
   if k='buttons'and p_patch->'display'->>k not in('pill','rounded','square','outline')then raise exception 'Invalid buttons';end if;
   if k='density'and p_patch->'display'->>k not in('comfortable','compact')then raise exception 'Invalid density';end if;
   if k='background'and p_patch->'display'->>k not in('plain','gradient')then raise exception 'Invalid background';end if;
  end loop;
 end if;
 if p_patch ? 'pins' and (jsonb_typeof(p_patch->'pins')<>'array' or jsonb_array_length(p_patch->'pins')>15)then raise exception 'Invalid tabs';end if;
 insert into public.member_preferences(shop_id,owner_id)values(m.shop_id,p_owner)on conflict do nothing;
 select * into r from public.member_preferences where shop_id=m.shop_id and owner_id=p_owner for update;
 if r.revision<>p_expected then raise exception 'PREFERENCE_CONFLICT: reload before saving';end if;
 update public.member_preferences set prefs=prefs||p_patch,revision=revision+1,updated_at=now(),admin_changed_at=case when m.role='admin' then now() else admin_changed_at end where shop_id=m.shop_id and owner_id=p_owner returning * into r;
 return to_jsonb(r);
end;$$;


do $$begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime')then
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime'and schemaname='public'and tablename='member_preferences')then alter publication supabase_realtime add table public.member_preferences;end if;
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime'and schemaname='public'and tablename='connected_devices')then alter publication supabase_realtime add table public.connected_devices;end if;
 end if;
end$$;

create or replace function public.manage_device(p_id uuid,p_revoke boolean default false,p_overrides jsonb default '{}'::jsonb) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare m public.shop_members;k text;
begin
 if not public.device_allowed()then raise exception 'Device access revoked';end if;
 select * into m from public.shop_members where user_id=auth.uid();if not found or m.role<>'admin' then raise exception 'Admin only';end if;
 if jsonb_typeof(p_overrides)<>'object' or pg_column_size(p_overrides)>2000 then raise exception 'Invalid device settings';end if;
 for k in select jsonb_object_keys(p_overrides)loop if k not in('theme','dark','accent','glass','themeMode','display')or jsonb_typeof(p_overrides->k)='null'then raise exception 'Only device appearance overrides are supported';end if;end loop;
 if p_overrides ? 'theme' and p_overrides->>'theme' not in('glass','ember','teal','classic')then raise exception 'Invalid theme';end if;
 if p_overrides ? 'dark' and jsonb_typeof(p_overrides->'dark')<>'boolean'then raise exception 'Invalid appearance';end if;
 if p_overrides ? 'accent' and p_overrides->>'accent' !~ '^#[0-9A-Fa-f]{6}$'then raise exception 'Invalid accent';end if;
 if p_overrides ? 'glass' and (jsonb_typeof(p_overrides->'glass')<>'number' or (p_overrides->>'glass')::numeric not between 0 and 100)then raise exception 'Invalid glass intensity';end if;
 if p_overrides?'themeMode'and p_overrides->>'themeMode'not in('light','dark','auto')then raise exception 'Invalid theme mode';end if;
 if p_overrides ? 'display' then
  if jsonb_typeof(p_overrides->'display')<>'object' then raise exception 'Invalid display';end if;
  for k in select jsonb_object_keys(p_overrides->'display')loop
   if k not in('buttons','density','background')or jsonb_typeof(p_overrides->'display'->k)<>'string' then raise exception 'Invalid display';end if;
   if k='buttons'and p_overrides->'display'->>k not in('pill','rounded','square','outline')then raise exception 'Invalid buttons';end if;
   if k='density'and p_overrides->'display'->>k not in('comfortable','compact')then raise exception 'Invalid density';end if;
   if k='background'and p_overrides->'display'->>k not in('plain','gradient')then raise exception 'Invalid background';end if;
  end loop;
 end if;
 update public.connected_devices set revoked=p_revoke,overrides=p_overrides where id=p_id and shop_id=m.shop_id;
 if not found then raise exception 'Device missing';end if;
end;$$;



-- Ideas are new, separate from immutable financial snapshots.
create table if not exists public.shop_ideas(
 id uuid primary key,
 shop_id uuid not null references public.shops(id),
 author_id uuid not null references auth.users(id),
 revision bigint not null default 1,
 data jsonb not null,
 updated_at timestamptz not null default now()
);
alter table public.shop_ideas enable row level security;
revoke all on public.shop_ideas from anon,authenticated;
grant select on public.shop_ideas to authenticated;
drop policy if exists shop_ideas_read on public.shop_ideas;
create policy shop_ideas_read on public.shop_ideas for select to authenticated using(public.device_allowed() and shop_id in(select shop_id from public.shop_members where user_id=auth.uid()));
create or replace function public.save_shop_idea(p_id uuid,p_expected bigint,p_data jsonb)returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare m public.shop_members;r public.shop_ideas;k text;v jsonb;
begin
 if not public.device_allowed()then raise exception 'Device access revoked';end if;
 select * into m from public.shop_members where user_id=auth.uid();if not found then raise exception 'FORBIDDEN';end if;
 if p_expected<0 or jsonb_typeof(p_data)<>'object' or pg_column_size(p_data)>350000 then raise exception 'Invalid idea';end if;
 for k in select jsonb_object_keys(p_data)loop
  if k not in('title','description','category','tags','priority','deadline','progress','status','favorite','archived','deleted','image','attachments')or jsonb_typeof(p_data->k)='null'then raise exception 'Invalid idea field';end if;
 end loop;
 if not(p_data?'title')or jsonb_typeof(p_data->'title')<>'string'or length(trim(p_data->>'title')) not between 1 and 160 then raise exception 'Idea title required';end if;
 if length(coalesce(p_data->>'description',''))>20000 or length(coalesce(p_data->>'category',''))>80 then raise exception 'Idea text too long';end if;
 if p_data?'description'and jsonb_typeof(p_data->'description')<>'string'or p_data?'category'and jsonb_typeof(p_data->'category')<>'string'then raise exception 'Invalid text';end if;
 if p_data?'priority'and p_data->>'priority'not in('low','medium','high')or p_data?'status'and p_data->>'status'not in('inbox','developing','done')then raise exception 'Invalid idea state';end if;
 if p_data?'progress'and (jsonb_typeof(p_data->'progress')<>'number'or (p_data->>'progress')::numeric not between 0 and 100)then raise exception 'Invalid progress';end if;
 if p_data?'deadline'and (jsonb_typeof(p_data->'deadline')<>'string'or (p_data->>'deadline'<>''and p_data->>'deadline' !~ '^\d{4}-\d{2}-\d{2}$'))then raise exception 'Invalid deadline';end if;
 foreach k in array array['favorite','archived','deleted']loop if p_data?k and jsonb_typeof(p_data->k)<>'boolean'then raise exception 'Invalid idea flag';end if;end loop;
 if p_data?'tags'then
  if jsonb_typeof(p_data->'tags')<>'array'or jsonb_array_length(p_data->'tags')>15 then raise exception 'Invalid tags';end if;
  for v in select * from jsonb_array_elements(p_data->'tags')loop if jsonb_typeof(v)<>'string'or length(v#>>'{}')>50 then raise exception 'Invalid tag';end if;end loop;
 end if;
 if p_data?'image'and(jsonb_typeof(p_data->'image')<>'string'or length(p_data->>'image')>300000 or (p_data->>'image'<>''and p_data->>'image'!~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$'))then raise exception 'Invalid idea image';end if;
 if p_data?'attachments'then
  if jsonb_typeof(p_data->'attachments')<>'array'or jsonb_array_length(p_data->'attachments')>5 then raise exception 'Invalid attachments';end if;
  for v in select * from jsonb_array_elements(p_data->'attachments')loop
   if jsonb_typeof(v)<>'object'or not(v?'name'and v?'path')or jsonb_typeof(v->'name')<>'string'or length(v->>'name')>200 or jsonb_typeof(v->'path')<>'string'or split_part(v->>'path','/',1)<>m.shop_id::text then raise exception 'Invalid attachment path';end if;
  end loop;
 end if;
 select * into r from public.shop_ideas where id=p_id for update;
 if found then
  if r.shop_id<>m.shop_id or(r.author_id<>auth.uid()and m.role<>'admin')then raise exception 'FORBIDDEN';end if;
  if r.revision<>p_expected then raise exception 'IDEA_CONFLICT: preserve draft and review latest';end if;
  update public.shop_ideas set data=p_data,revision=revision+1,updated_at=now()where id=p_id returning * into r;
 else
  if p_expected<>0 then raise exception 'IDEA_CONFLICT: record missing';end if;
  insert into public.shop_ideas(id,shop_id,author_id,data)values(p_id,m.shop_id,auth.uid(),p_data)returning * into r;
 end if;
 return to_jsonb(r);
end;$$;
revoke all on function public.save_shop_idea(uuid,bigint,jsonb) from public,anon;
grant execute on function public.save_shop_idea(uuid,bigint,jsonb) to authenticated;
do $$begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime')and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime'and schemaname='public'and tablename='shop_ideas')then alter publication supabase_realtime add table public.shop_ideas;end if;
end$$;


-- 3.2. Run on the existing shop; never reruns provisioning.
create table if not exists public.shop_contacts(
 id uuid primary key default gen_random_uuid(), shop_id uuid not null references public.shops(id),
 name text not null check(length(name) between 1 and 160), phones jsonb not null default '[]' check(jsonb_typeof(phones)='array' and jsonb_array_length(phones)<=15),
 fingerprint text not null, updated_at timestamptz not null default now(), unique(shop_id,fingerprint),unique(shop_id,id));
create table if not exists public.party_contact_links(
 shop_id uuid references public.shops(id), party_type text check(party_type in('vendor','customer')),party_id text,
 contact_id uuid not null,phone text not null check(phone ~ '^\+[1-9][0-9]{7,14}$'),consent_sms boolean not null default false,consent_whatsapp boolean not null default false,
 updated_at timestamptz not null default now(),primary key(shop_id,party_type,party_id),foreign key(shop_id,contact_id)references public.shop_contacts(shop_id,id));
create table if not exists public.shop_message_settings(
 shop_id uuid primary key references public.shops(id),revision bigint not null default 1,
 data jsonb not null default '{"language":"te","automatic":false,"channels":["sms"],"events":["purchase","order","payment"],"templates":{}}');
-- No client grants/policies on encrypted credentials. Ciphertext is encrypted by Edge Function AES-GCM.
create table if not exists public.shop_integrations(
 id uuid primary key,shop_id uuid not null references public.shops(id),kind text not null check(kind in('ai','sms','whatsapp')),
 name text not null,config jsonb not null,sealed text not null,active boolean not null default false,updated_at timestamptz not null default now());
create unique index if not exists shop_integration_active on public.shop_integrations(shop_id,kind)where active;
create table if not exists public.message_outbox(
 id uuid primary key default gen_random_uuid(),shop_id uuid not null references public.shops(id),event_key text not null,
 event_type text not null,party_type text not null,party_id text not null,facts jsonb not null,
 channel text not null check(channel in('sms','whatsapp')),language text not null default 'te',body text,
 recipient text,status text not null default 'draft' check(status in('draft','sending','sent','unknown','failed','cancelled')),
 provider_id text,detail text,created_at timestamptz not null default now(),unique(shop_id,event_key,channel));
create table if not exists public.transaction_edits(
 id uuid primary key default gen_random_uuid(),shop_id uuid not null references public.shops(id),user_id uuid not null,kind text not null,record_id text not null,reason text not null,
 before_data jsonb not null,after_data jsonb not null,created_at timestamptz not null default now());
do $$declare t text;begin
 foreach t in array array['shop_contacts','party_contact_links','shop_message_settings','shop_integrations','message_outbox','transaction_edits']loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from anon,authenticated',t);
 execute format('grant all on public.%I to service_role',t);
 if t<>'shop_integrations'then
 execute format('grant select on public.%I to authenticated',t);
 execute format('drop policy if exists shop_read on public.%I',t);
 execute format('create policy shop_read on public.%I for select to authenticated using(public.device_allowed() and shop_id in(select shop_id from public.shop_members where user_id=auth.uid()))',t);
 end if;end loop;
end$$;
create or replace function public.import_shop_contacts(p_contacts jsonb)returns integer
language plpgsql security definer set search_path=public,pg_temp as $$
declare m public.shop_members;c jsonb;n integer:=0;fp text;ph jsonb;
begin
 if not public.device_allowed()then raise exception 'Device revoked';end if;
 select * into m from shop_members where user_id=auth.uid();if not found then raise exception 'FORBIDDEN';end if;
 if jsonb_typeof(p_contacts)<>'array'or jsonb_array_length(p_contacts)>100 or pg_column_size(p_contacts)>150000 then raise exception 'Import at most100 contacts per batch';end if;
 for c in select * from jsonb_array_elements(p_contacts)loop
 if jsonb_typeof(c->'name')is distinct from 'string' or length(trim(c->>'name')) not between 1 and 160 or c->>'name'is null or jsonb_typeof(c->'phones')<>'array'or jsonb_array_length(c->'phones')>15 then raise exception 'Invalid contact';end if;
 for ph in select * from jsonb_array_elements(c->'phones')loop if jsonb_typeof(ph)<>'string'or length(ph#>>'{}')>40 then raise exception 'Invalid phone';end if;end loop;
 fp:=md5(lower(trim(c->>'name'))||':'||(c->'phones')::text);
 insert into shop_contacts(shop_id,name,phones,fingerprint)values(m.shop_id,trim(c->>'name'),c->'phones',fp)on conflict(shop_id,fingerprint)do nothing;
 n:=n+1;end loop;return n;
end$$;
create or replace function public.link_party_contact(p_type text,p_party text,p_contact uuid,p_phone text,p_sms boolean default null,p_whatsapp boolean default null)returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare m public.shop_members;c public.shop_contacts;
begin
 if not public.device_allowed()then raise exception 'Device revoked';end if;select * into m from shop_members where user_id=auth.uid();if not found then raise exception 'FORBIDDEN';end if;
 if p_type not in('vendor','customer')then raise exception 'Invalid party';end if;
 if not exists(select 1 from shop_state s,jsonb_array_elements(s.data->case when p_type='vendor'then 'vendors'else 'customers'end)p where s.shop_id=m.shop_id and p->>'id'=p_party)then raise exception 'Save and sync party before linking';end if;
 select * into c from shop_contacts where id=p_contact and shop_id=m.shop_id;if not found then raise exception 'Contact missing';end if;
 if not(c.phones @> jsonb_build_array(p_phone))then raise exception 'Choose a normalized number from the imported contact';end if;
 if m.role<>'admin'and(p_sms is not null or p_whatsapp is not null)then raise exception 'Only Admin records recipient consent';end if;
 insert into party_contact_links(shop_id,party_type,party_id,contact_id,phone,consent_sms,consent_whatsapp)values(m.shop_id,p_type,p_party,p_contact,p_phone,coalesce(p_sms,false),coalesce(p_whatsapp,false))
 on conflict(shop_id,party_type,party_id)do update set contact_id=excluded.contact_id,phone=excluded.phone,
 consent_sms=case when party_contact_links.phone<>excluded.phone or party_contact_links.contact_id<>excluded.contact_id then coalesce(p_sms,false)else coalesce(p_sms,party_contact_links.consent_sms)end,
 consent_whatsapp=case when party_contact_links.phone<>excluded.phone or party_contact_links.contact_id<>excluded.contact_id then coalesce(p_whatsapp,false)else coalesce(p_whatsapp,party_contact_links.consent_whatsapp)end,updated_at=now();
end$$;
create or replace function public.save_message_settings(p_expected bigint,p_data jsonb)returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare m public.shop_members;r public.shop_message_settings;x jsonb;
begin
 if not public.device_allowed()then raise exception 'Device revoked';end if;select * into m from shop_members where user_id=auth.uid();if m.role is distinct from 'admin'then raise exception 'Admin only';end if;
 if jsonb_typeof(p_data)<>'object'or not(p_data ?& array['language','automatic','channels','events','templates'])or pg_column_size(p_data)>12000 or p_data->>'language'not in('te','en')or jsonb_typeof(p_data->'automatic')<>'boolean'or jsonb_typeof(p_data->'channels')<>'array'or jsonb_typeof(p_data->'events')<>'array'or jsonb_typeof(p_data->'templates')<>'object'then raise exception 'Invalid message settings';end if;
 if jsonb_array_length(p_data->'channels')>2 or jsonb_array_length(p_data->'events')>6 then raise exception 'Too many message options';end if;
 for x in select value from jsonb_each(p_data->'templates')loop if jsonb_typeof(x)<>'string'or length(x#>>'{}')>2000 then raise exception 'Invalid preferred template';end if;end loop;
 for x in select * from jsonb_array_elements(p_data->'channels')loop if x#>>'{}'not in('sms','whatsapp')then raise exception 'Invalid channel';end if;end loop;
 for x in select * from jsonb_array_elements(p_data->'events')loop if x#>>'{}'not in('purchase','order','payment','status','refund','return')then raise exception 'Invalid event';end if;end loop;
 insert into shop_message_settings(shop_id)values(m.shop_id)on conflict do nothing;select * into r from shop_message_settings where shop_id=m.shop_id for update;
 if r.revision<>p_expected and not(p_expected=0 and r.revision=1)then raise exception 'SETTINGS_CONFLICT';end if;
 update shop_message_settings set data=p_data,revision=revision+1 where shop_id=m.shop_id;
end$$;
-- Capture only newly COMMITTED activities. Historical initialization never queues messages.
create or replace function public.queue_activity_messages()returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
declare a jsonb;prev jsonb;t text;ch text;typ text;party text;pid text;ek text;s jsonb;
begin
 if old.data is null then return new;end if;
 select data into s from shop_message_settings where shop_id=new.shop_id;
 s:=coalesce(s,'{"language":"te","channels":["sms"],"events":["purchase","order","payment","status","refund","return"]}');
 foreach t in array array['purchases','orders','payments','refunds','returns']loop
 for a in select * from jsonb_array_elements(coalesce(new.data->t,'[]'))loop
 select x into prev from jsonb_array_elements(coalesce(old.data->t,'[]'))x where x->>'id'=a->>'id';
 typ:=case t when 'purchases'then 'purchase'when 'orders'then 'order'when 'payments'then 'payment'when 'returns'then 'return'else 'refund'end;
 if prev is not null then
 if t='orders'and prev->>'status'is distinct from a->>'status'then typ:='status';else continue;end if;end if;
 if coalesce((a->>'imported')::boolean,false)then continue;end if;
 if not((s->'events')?typ)then continue;end if;
 party:=case when t='purchases'or t='returns'and a->>'kind'='purchase'then 'vendor'when t='orders'or t='returns'then 'customer'else a->>'partyType'end;
 pid:=case when t='purchases'then a->>'vendorId'when t='orders'then a->>'customerId'else a->>'partyId'end;
 if pid is null or party not in('vendor','customer')then continue;end if;
 ek:=t||':'||(a->>'id')||case when typ='status'then ':'||(a->>'status')else ''end;
 for ch in select jsonb_array_elements_text(s->'channels')loop
 insert into message_outbox(shop_id,event_key,event_type,party_type,party_id,facts,channel,language)
 values(new.shop_id,ek,typ,party,pid,a,ch,coalesce(s->>'language','te'))on conflict(shop_id,event_key,channel)do nothing;
 end loop;end loop;end loop;return new;
end$$;
drop trigger if exists queue_activity_messages on public.shop_state;
create trigger queue_activity_messages after update of data on public.shop_state for each row execute function public.queue_activity_messages();
-- Serialize credential activation; service-role only.
create or replace function public.configure_shop_integration(p_shop uuid,p_id uuid,p_kind text,p_name text,p_config jsonb,p_sealed text,p_active boolean,p_delete boolean default false)returns void
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 perform 1 from shops where id=p_shop for update;
 if p_delete then delete from shop_integrations where shop_id=p_shop and id=p_id;return;end if;
 if p_active then update shop_integrations set active=false where shop_id=p_shop and kind=p_kind;end if;
 insert into shop_integrations(id,shop_id,kind,name,config,sealed,active)values(p_id,p_shop,p_kind,p_name,p_config,p_sealed,p_active)
 on conflict(id)do update set name=excluded.name,config=excluded.config,sealed=excluded.sealed,active=excluded.active,updated_at=now()where shop_integrations.shop_id=p_shop and shop_integrations.kind=p_kind;
end$$;
create or replace function public.claim_outbox(p_shop uuid,p_id uuid,p_phone text,p_body text)returns boolean
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 update message_outbox set status='sending',recipient=p_phone,body=p_body,detail='Dispatch claimed; no automatic retry after ambiguous result'
 where id=p_id and shop_id=p_shop and status='draft';return found;
end$$;
revoke all on function public.configure_shop_integration(uuid,uuid,text,text,jsonb,text,boolean,boolean),public.claim_outbox(uuid,uuid,text,text)from public,anon,authenticated;
grant execute on function public.configure_shop_integration(uuid,uuid,text,text,jsonb,text,boolean,boolean),public.claim_outbox(uuid,uuid,text,text)to service_role;
revoke all on function public.import_shop_contacts(jsonb),public.link_party_contact(text,text,uuid,text,boolean,boolean),public.save_message_settings(bigint,jsonb)from public,anon;
grant execute on function public.import_shop_contacts(jsonb),public.link_party_contact(text,text,uuid,text,boolean,boolean),public.save_message_settings(bigint,jsonb)to authenticated;

do $$declare t text;begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime')then
 foreach t in array array['shop_contacts','party_contact_links','shop_message_settings','message_outbox']loop
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime'and schemaname='public'and tablename=t)then execute format('alter publication supabase_realtime add table public.%I',t);end if;
 end loop;end if;
end$$;


--3.2 Controlled Admin-only edits. Original values retained in transaction_edits.
create or replace function public.save_shop_state(p_expected bigint,p_data jsonb) returns bigint
language plpgsql security definer set search_path=public,pg_temp as $$
declare m public.shop_members; s public.shop_state; k text; e jsonb; oldrow jsonb; source jsonb;
begin
 if not public.device_allowed()then raise exception 'Device access revoked';end if;
 select * into m from public.shop_members where user_id=auth.uid();
 if not found then raise exception 'FORBIDDEN'; end if;
 select * into s from public.shop_state where shop_id=m.shop_id for update;
 if not found then raise exception 'Shop missing';end if;
 if s.revision<>p_expected then raise exception 'CONFLICT: refresh cloud before retrying';end if;
 if s.data is null and m.role<>'admin' then raise exception 'Admin must initialize shop';end if;
 if pg_column_size(p_data)>8000000 then raise exception 'Snapshot too large; store bills in Storage';end if;
 if jsonb_typeof(p_data->'business') is distinct from 'object' then raise exception 'Business required';end if;
 foreach k in array array['owners','products','vendors','customers','purchases','orders','payments','expenses','deliveries','reminders','documents','activity','notifications','monthlySummaries','inventoryMovements','villages'] loop
  if jsonb_typeof(p_data->k) is distinct from 'array' then raise exception 'Invalid array: %',k;end if;
 end loop;
 if jsonb_array_length(p_data->'owners')<1 or jsonb_array_length(p_data->'owners')>50 or not exists(select 1 from jsonb_array_elements(p_data->'owners')o where o->>'role'='admin' and not coalesce((o->>'archived')::boolean,false))then raise exception 'Keep an active Admin; maximum 50 profiles';end if;
 if s.data is not null and exists(select 1 from jsonb_array_elements(s.data->'owners')o where not exists(select 1 from jsonb_array_elements(p_data->'owners')n where n->>'id'=o->>'id'))then raise exception 'Archive profiles; never remove historical identities';end if;
 if exists(select 1 from jsonb_array_elements(p_data->'owners')o where o->>'id' is null or o->>'id' !~ '^[a-zA-Z0-9_-]+$' or o->>'role' not in('owner','admin'))or (select count(distinct o->>'id')from jsonb_array_elements(p_data->'owners')o)<>jsonb_array_length(p_data->'owners')then raise exception 'Invalid or duplicate profile';end if;
 if m.role<>'admin' and (s.data->'owners' is distinct from p_data->'owners' or s.data->'business' is distinct from p_data->'business') then raise exception 'Admin-only settings';end if;
 foreach k in array array['payments','expenses'] loop
  for e in select * from jsonb_array_elements(p_data->k) loop
   if jsonb_typeof(e->'amount') is distinct from 'number' or (e->>'amount')::numeric <= 0 then raise exception 'Invalid amount';end if;
  end loop;
 end loop;
 for e in select * from jsonb_array_elements(p_data->'purchases') loop
  foreach k in array array['boxes','weightPerBox','ratePerKg','totalWeight','totalAmount'] loop
   if jsonb_typeof(e->k) is distinct from 'number' or (e->>k)::numeric<=0 then raise exception 'Invalid purchase field: %',k;end if;
  end loop;
  if round((e->>'boxes')::numeric*(e->>'weightPerBox')::numeric,2)<>(e->>'totalWeight')::numeric or round((e->>'totalWeight')::numeric*(e->>'ratePerKg')::numeric,2)+coalesce((e->>'taxAmount')::numeric,0)<>(e->>'totalAmount')::numeric then raise exception 'Purchase totals mismatch';end if;
  if not exists(select 1 from jsonb_array_elements(p_data->'vendors') v where v->>'id'=e->>'vendorId') or not exists(select 1 from jsonb_array_elements(p_data->'products') v where v->>'id'=e->>'productId') then raise exception 'Purchase reference missing';end if;
 end loop;
 for e in select * from jsonb_array_elements(p_data->'orders') loop
  foreach k in array array['quantity','rate','totalAmount'] loop
   if jsonb_typeof(e->k) is distinct from 'number' or (e->>k)::numeric<=0 then raise exception 'Invalid order field';end if;
  end loop;
  if round((e->>'quantity')::numeric*(e->>'rate')::numeric,2)+coalesce((e->>'taxAmount')::numeric,0)<>(e->>'totalAmount')::numeric then raise exception 'Order totals mismatch';end if;
  if not exists(select 1 from jsonb_array_elements(p_data->'customers') v where v->>'id'=e->>'customerId') or not exists(select 1 from jsonb_array_elements(p_data->'products') v where v->>'id'=e->>'productId') then raise exception 'Order reference missing';end if;
 end loop;
 for e in select * from jsonb_array_elements(p_data->'payments') loop
  if e->>'partyType'='vendor' then
   if not exists(select 1 from jsonb_array_elements(p_data->'vendors')v where v->>'id'=e->>'partyId') then raise exception 'Payment vendor missing';end if;
  elsif e->>'partyType'='customer' then
   if not exists(select 1 from jsonb_array_elements(p_data->'customers')v where v->>'id'=e->>'partyId') then raise exception 'Payment customer missing';end if;
  else raise exception 'Payment party type missing';end if;
 end loop;
 -- Append-only financial history for ordinary owners; admin restores remain explicit.
 if m.role<>'admin' and s.data is not null then
  foreach k in array array['purchases','payments','expenses','inventoryMovements','returns','refunds'] loop
   for oldrow in select * from jsonb_array_elements(coalesce(s.data->k,'[]'::jsonb)) loop
    if not exists(select 1 from jsonb_array_elements(coalesce(p_data->k,'[]'::jsonb))n where n->>'id'=oldrow->>'id' and n=oldrow)then
      if not exists(select 1 from public.transaction_edits a,jsonb_array_elements(coalesce(p_data->k,'[]'))n where a.id::text=current_setting('wholesale.amendment_id',true) and a.shop_id=m.shop_id and a.user_id=auth.uid() and a.kind=k and a.record_id=oldrow->>'id' and a.before_data=oldrow and a.after_data=n)then raise exception 'Financial history immutable; use return/refund/correction';end if;
    end if;
   end loop;
  end loop;
  for oldrow in select * from jsonb_array_elements(s.data->'orders')loop
   select n into e from jsonb_array_elements(p_data->'orders')n where n->>'id'=oldrow->>'id';
   if e is null or (oldrow->>'status' in('delivered','cancelled') and e<>oldrow)then raise exception 'Order financial values immutable';end if;
   if (e-'status')<>(oldrow-'status') and not exists(select 1 from public.transaction_edits a where a.id::text=current_setting('wholesale.amendment_id',true) and a.shop_id=m.shop_id and a.user_id=auth.uid() and a.kind='orders' and a.record_id=oldrow->>'id' and a.before_data=oldrow and a.after_data=e)then raise exception 'Order financial values immutable';end if;
  end loop;
 end if;
 foreach k in array array['returns','refunds']loop
  if p_data ? k and jsonb_typeof(p_data->k)<>'array' then raise exception 'Invalid correction array';end if;
  for e in select * from jsonb_array_elements(coalesce(p_data->k,'[]'::jsonb)) loop
   if jsonb_typeof(e->'amount') is distinct from 'number' or (e->>'amount')::numeric<=0 then raise exception 'Invalid correction amount';end if;
   if k='returns' then
    if jsonb_typeof(e->'quantity') is distinct from 'number' or (e->>'quantity')::numeric<=0 then raise exception 'Invalid return quantity';end if;
    if e->>'kind' not in('purchase','order')then raise exception 'Invalid return kind';end if;
    select n into source from jsonb_array_elements(p_data->case when e->>'kind'='purchase' then 'purchases' else 'orders' end)n where n->>'id'=e->>'sourceId';
    if source is null then raise exception 'Return source missing';end if;
    if (select sum((n->>'quantity')::numeric) from jsonb_array_elements(p_data->'returns')n where n->>'sourceId'=e->>'sourceId' and n->>'kind'=e->>'kind')>coalesce((source->>'totalWeight')::numeric,(source->>'quantity')::numeric) then raise exception 'Excess return quantity';end if;
    if (select sum((n->>'amount')::numeric) from jsonb_array_elements(p_data->'returns')n where n->>'sourceId'=e->>'sourceId' and n->>'kind'=e->>'kind')>(source->>'totalAmount')::numeric then raise exception 'Excess return credit';end if;
   end if;
  end loop;
 end loop;
 -- Stock validation includes reservations and return movements, so concurrent saves cannot overdraw.
 for e in select jsonb_build_object('productId',x->>'productId','total',sum(case when x->>'type' in ('purchase_in','return_in','adjust') then (x->>'qtyKg')::numeric when x->>'type' in ('delivery_out','damage_out') then -(x->>'qtyKg')::numeric else 0 end),'reserved',sum(case when x->>'type'='order_reserve' then (x->>'qtyKg')::numeric when x->>'type' in ('delivery_out','cancel_release') then -(x->>'qtyKg')::numeric else 0 end)) from jsonb_array_elements(p_data->'inventoryMovements')x group by x->>'productId' loop
  if (e->>'total')::numeric < -0.001 or (e->>'reserved')::numeric < -0.001 or (e->>'total')::numeric<(e->>'reserved')::numeric-0.001 then raise exception 'Insufficient stock/reservation mismatch';end if;
 end loop;
 update public.shop_state set data=p_data,revision=revision+1,updated_at=now() where shop_id=m.shop_id returning revision into p_expected;
 insert into public.shop_audit(shop_id,user_id,owner_id,revision)values(m.shop_id,auth.uid(),m.owner_id,p_expected);
 return p_expected;
end;$$;

-- Run after 005. Preserves existing layouts; legacy wide is normalized to large on save.
create or replace function public.save_member_preferences(p_owner text,p_expected bigint,p_patch jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare m public.shop_members;r public.member_preferences;k text;w jsonb;seen text[]:='{}';
begin
 if not public.device_allowed() then raise exception 'Device access revoked';end if;
 select * into m from public.shop_members where user_id=auth.uid();if not found or (m.role<>'admin' and m.owner_id<>p_owner)then raise exception 'FORBIDDEN';end if;
 if not exists(select 1 from public.shop_state s,jsonb_array_elements(s.data->'owners')o where s.shop_id=m.shop_id and o->>'id'=p_owner and not coalesce((o->>'archived')::boolean,false))then raise exception 'Profile missing or archived';end if;
 if jsonb_typeof(p_patch)<>'object' or pg_column_size(p_patch)>16000 then raise exception 'Invalid preferences';end if;
 for k in select jsonb_object_keys(p_patch)loop
  if jsonb_typeof(p_patch->k)='null' then raise exception 'Invalid null preference';end if;
  if k not in('lang','dashboard','pins','theme','dark','accent','glass','themeMode','display','accessibility','homeScreen')then raise exception 'Unknown preference';end if;
  if m.role<>'admin' and k in('theme','dark','accent','glass','themeMode','display')then raise exception 'Only Admin changes appearance';end if;
 end loop;
 if p_patch ? 'lang' and p_patch->>'lang' not in('en','te','mix')then raise exception 'Invalid language';end if;
 if p_patch ? 'theme' and p_patch->>'theme' not in('glass','ember','teal','classic')then raise exception 'Invalid theme';end if;
 if p_patch ? 'dark' and jsonb_typeof(p_patch->'dark')<>'boolean'then raise exception 'Invalid appearance';end if;
 if p_patch ? 'accent' and p_patch->>'accent' !~ '^#[0-9A-Fa-f]{6}$'then raise exception 'Invalid accent';end if;
 if p_patch ? 'glass' and (jsonb_typeof(p_patch->'glass')<>'number' or (p_patch->>'glass')::numeric not between 0 and 100)then raise exception 'Invalid glass intensity';end if;
 if p_patch ? 'dashboard' then
  if jsonb_typeof(p_patch->'dashboard')<>'array' or jsonb_array_length(p_patch->'dashboard')>7 then raise exception 'Invalid dashboard';end if;
  for w in select * from jsonb_array_elements(p_patch->'dashboard')loop
   if w->>'id' not in('briefing','totals','stock','deliveries','tasks','activity','chart') or w->>'id'=any(seen) or w->>'size' not in('small','medium','large','wide') or not(w?'id' and w?'size')then raise exception 'Invalid widget';end if;seen:=array_append(seen,w->>'id');
  end loop;
 end if;
 if p_patch ? 'dashboard' then select jsonb_set(p_patch,'{dashboard}',coalesce(jsonb_agg(case when x->>'size'='wide' then jsonb_set(x,'{size}','"large"')else x end),'[]')) into p_patch from jsonb_array_elements(p_patch->'dashboard')x;end if;
 if p_patch ? 'themeMode' and p_patch->>'themeMode' not in('light','dark','auto')then raise exception 'Invalid theme mode';end if;
 if p_patch ? 'homeScreen' and p_patch->>'homeScreen' not in('dashboard','purchases','orders','ideas','reminders')then raise exception 'Invalid home screen';end if;
 if p_patch ? 'accessibility' then
  if jsonb_typeof(p_patch->'accessibility')<>'object' then raise exception 'Invalid accessibility';end if;
  for k in select jsonb_object_keys(p_patch->'accessibility')loop
   if k not in('fontScale','contrast','reducedMotion') or jsonb_typeof(p_patch->'accessibility'->k)='null' then raise exception 'Invalid accessibility';end if;
   if k='fontScale' then if jsonb_typeof(p_patch->'accessibility'->k)<>'number' or (p_patch->'accessibility'->>k)::numeric not between 1 and 1.4 then raise exception 'Invalid font size';end if;
   elsif jsonb_typeof(p_patch->'accessibility'->k)<>'boolean' then raise exception 'Invalid accessibility';end if;
  end loop;
 end if;
 if p_patch ? 'display' then
  if jsonb_typeof(p_patch->'display')<>'object' then raise exception 'Invalid display';end if;
  for k in select jsonb_object_keys(p_patch->'display')loop
   if k not in('buttons','density','background','radius','blur','opacity')or jsonb_typeof(p_patch->'display'->k)<>'string' then raise exception 'Invalid display';end if;
   if k='buttons'and p_patch->'display'->>k not in('pill','rounded','square','outline')then raise exception 'Invalid buttons';end if;
   if k='density'and p_patch->'display'->>k not in('comfortable','compact','spacious')then raise exception 'Invalid density';end if;
   if k='radius'and p_patch->'display'->>k not in('12','20','28')then raise exception 'Invalid radius';end if;
   if k='blur'and p_patch->'display'->>k not in('0','8','18','26')then raise exception 'Invalid blur';end if;
   if k='opacity'and p_patch->'display'->>k not in('80','90','100')then raise exception 'Invalid opacity';end if;
   if k='background'and p_patch->'display'->>k not in('plain','gradient')then raise exception 'Invalid background';end if;
  end loop;
 end if;
 if p_patch ? 'pins' and (jsonb_typeof(p_patch->'pins')<>'array' or jsonb_array_length(p_patch->'pins')>15)then raise exception 'Invalid tabs';end if;
 insert into public.member_preferences(shop_id,owner_id)values(m.shop_id,p_owner)on conflict do nothing;
 select * into r from public.member_preferences where shop_id=m.shop_id and owner_id=p_owner for update;
 if r.revision<>p_expected then raise exception 'PREFERENCE_CONFLICT: reload before saving';end if;
 update public.member_preferences set prefs=prefs||p_patch,revision=revision+1,updated_at=now(),admin_changed_at=case when m.role='admin' then now() else admin_changed_at end where shop_id=m.shop_id and owner_id=p_owner returning * into r;
 return to_jsonb(r);
end;$$;


create or replace function public.manage_device(p_id uuid,p_revoke boolean default false,p_overrides jsonb default '{}'::jsonb) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare m public.shop_members;k text;
begin
 if not public.device_allowed()then raise exception 'Device access revoked';end if;
 select * into m from public.shop_members where user_id=auth.uid();if not found or m.role<>'admin' then raise exception 'Admin only';end if;
 if jsonb_typeof(p_overrides)<>'object' or pg_column_size(p_overrides)>2000 then raise exception 'Invalid device settings';end if;
 for k in select jsonb_object_keys(p_overrides)loop if k not in('theme','dark','accent','glass','themeMode','display')or jsonb_typeof(p_overrides->k)='null'then raise exception 'Only device appearance overrides are supported';end if;end loop;
 if p_overrides ? 'theme' and p_overrides->>'theme' not in('glass','ember','teal','classic')then raise exception 'Invalid theme';end if;
 if p_overrides ? 'dark' and jsonb_typeof(p_overrides->'dark')<>'boolean'then raise exception 'Invalid appearance';end if;
 if p_overrides ? 'accent' and p_overrides->>'accent' !~ '^#[0-9A-Fa-f]{6}$'then raise exception 'Invalid accent';end if;
 if p_overrides ? 'glass' and (jsonb_typeof(p_overrides->'glass')<>'number' or (p_overrides->>'glass')::numeric not between 0 and 100)then raise exception 'Invalid glass intensity';end if;
 if p_overrides?'themeMode'and p_overrides->>'themeMode'not in('light','dark','auto')then raise exception 'Invalid theme mode';end if;
 if p_overrides ? 'display' then
  if jsonb_typeof(p_overrides->'display')<>'object' then raise exception 'Invalid display';end if;
  for k in select jsonb_object_keys(p_overrides->'display')loop
   if k not in('buttons','density','background','radius','blur','opacity')or jsonb_typeof(p_overrides->'display'->k)<>'string' then raise exception 'Invalid display';end if;
   if k='buttons'and p_overrides->'display'->>k not in('pill','rounded','square','outline')then raise exception 'Invalid buttons';end if;
   if k='density'and p_overrides->'display'->>k not in('comfortable','compact','spacious')then raise exception 'Invalid density';end if;
   if k='radius'and p_overrides->'display'->>k not in('12','20','28')then raise exception 'Invalid radius';end if;
   if k='blur'and p_overrides->'display'->>k not in('0','8','18','26')then raise exception 'Invalid blur';end if;
   if k='opacity'and p_overrides->'display'->>k not in('80','90','100')then raise exception 'Invalid opacity';end if;
   if k='background'and p_overrides->'display'->>k not in('plain','gradient')then raise exception 'Invalid background';end if;
  end loop;
 end if;
 update public.connected_devices set revoked=p_revoke,overrides=p_overrides where id=p_id and shop_id=m.shop_id;
 if not found then raise exception 'Device missing';end if;
end;$$;

create or replace function public.amend_shop_transaction(p_expected bigint,p_kind text,p_id text,p_patch jsonb,p_reason text)returns bigint
language plpgsql security definer set search_path=public,pg_temp as $$
declare m public.shop_members;s public.shop_state;b jsonb;a jsonb;arr jsonb;v jsonb;k text;base numeric;tax numeric;pct numeric;qty numeric;delta numeric;aid uuid:=gen_random_uuid();rev bigint;
begin
 if not public.device_allowed()then raise exception 'Device revoked';end if;
 select * into m from shop_members where user_id=auth.uid();if m.role is distinct from 'admin'then raise exception 'Admin only';end if;
 if p_kind not in('purchases','orders','payments','expenses')or length(trim(p_reason))not between 5 and 1000 or p_reason is null or jsonb_typeof(p_patch)<>'object'then raise exception 'A detailed edit reason and supported record are required';end if;
 select * into s from shop_state where shop_id=m.shop_id for update;if s.revision<>p_expected then raise exception 'CONFLICT: reload before editing';end if;
 select x into b from jsonb_array_elements(s.data->p_kind)x where x->>'id'=p_id;if b is null then raise exception 'Record missing';end if;
 for k in select jsonb_object_keys(p_patch)loop
 if k not in('date','notes','boxes','weightPerBox','ratePerKg','quantity','rate','deliveryDate','amount','method','title','category')or jsonb_typeof(p_patch->k)='null'then raise exception 'Unsupported edit field';end if;end loop;
 a:=b;
 if p_kind='purchases'then
  if exists(select 1 from jsonb_array_elements(coalesce(s.data->'returns','[]'))r where r->>'kind'='purchase'and r->>'sourceId'=p_id)then raise exception 'Returned purchase locked; reconcile correction separately';end if;
  a:=a||(select coalesce(jsonb_object_agg(key,value),'{}')from jsonb_each(p_patch)where key in('date','notes','boxes','weightPerBox','ratePerKg'));
  if (a->>'boxes')::numeric<=0 or(a->>'weightPerBox')::numeric<=0 or(a->>'ratePerKg')::numeric<=0 then raise exception 'Positive weights/rate required';end if;
  qty:=round((a->>'boxes')::numeric*(a->>'weightPerBox')::numeric,2);base:=round(qty*(a->>'ratePerKg')::numeric,2);a:=a||jsonb_build_object('totalWeight',qty);
  delta:=qty-(b->>'totalWeight')::numeric;
  if delta<>0 and not coalesce((b->>'imported')::boolean,false)then
   v:=jsonb_build_object('id',aid::text,'productId',b->>'productId','type','adjust','qtyKg',delta,'refId',p_id,'reason','Audited purchase amendment: '||p_reason,'at',now());
   s.data:=jsonb_set(s.data,'{inventoryMovements}',(s.data->'inventoryMovements')||jsonb_build_array(v));
  end if;
 elsif p_kind='orders'then
  if b->>'status'not in('new','confirmed','preparing','ready')then raise exception 'Dispatched/completed/cancelled order locked';end if;
  a:=a||(select coalesce(jsonb_object_agg(key,value),'{}')from jsonb_each(p_patch)where key in('date','notes','quantity','rate','deliveryDate'));
  if (a->>'quantity')::numeric<=0 or(a->>'rate')::numeric<=0 then raise exception 'Positive quantity/rate required';end if;
  base:=round((a->>'quantity')::numeric*(a->>'rate')::numeric,2);delta:=(a->>'quantity')::numeric-(b->>'quantity')::numeric;
  if delta<>0 then
   v:=jsonb_build_object('id',aid::text,'productId',b->>'productId','type',case when delta>0 then 'order_reserve'else 'cancel_release'end,'qtyKg',abs(delta),'refId',aid::text,'reason','Audited order amendment: '||p_reason,'at',now());
   s.data:=jsonb_set(s.data,'{inventoryMovements}',(s.data->'inventoryMovements')||jsonb_build_array(v));
  end if;
  select coalesce(jsonb_agg(case when x->>'orderId'=p_id then x||jsonb_build_object('date',a->>'deliveryDate')else x end),'[]')into arr from jsonb_array_elements(s.data->'deliveries')x;s.data:=jsonb_set(s.data,'{deliveries}',arr);
 elsif p_kind='payments'then
  if coalesce(b->>'refId','')<>''then raise exception 'Bill-linked payment locked; use a reviewed cash correction/refund';end if;
  a:=a||(select coalesce(jsonb_object_agg(key,value),'{}')from jsonb_each(p_patch)where key in('date','notes','amount','method'));
 else
  a:=a||(select coalesce(jsonb_object_agg(key,value),'{}')from jsonb_each(p_patch)where key in('date','notes','amount','title','category'));
  if length(trim(a->>'title'))=0 then raise exception 'Title required';end if;
 end if;
 if p_kind in('purchases','orders')then
  pct:=coalesce((b->>'gstPercent')::numeric,0);tax:=round(base*pct/100,2);
  a:=a||jsonb_build_object('taxableAmount',base,'taxAmount',tax,'totalAmount',base+tax,'cgst',case when coalesce((b->>'interstate')::boolean,false)then 0 else round(tax/2,2)end,'sgst',case when coalesce((b->>'interstate')::boolean,false)then 0 else tax-round(tax/2,2)end,'igst',case when coalesce((b->>'interstate')::boolean,false)then tax else 0 end);
  if base+tax<coalesce((b->>'paidAmount')::numeric,0)then raise exception 'Bill would be below initial paid amount';end if;
 end if;
 if p_kind in('payments','expenses')and(a->>'amount')::numeric<=0 then raise exception 'Positive amount required';end if;
 perform (a->>'date')::date;if p_kind='orders'then perform(a->>'deliveryDate')::date;end if;
 select jsonb_agg(case when x->>'id'=p_id then a else x end)into arr from jsonb_array_elements(s.data->p_kind)x;s.data:=jsonb_set(s.data,array[p_kind],arr);
 insert into transaction_edits(id,shop_id,user_id,kind,record_id,reason,before_data,after_data)values(aid,m.shop_id,auth.uid(),p_kind,p_id,p_reason,b,a);
 perform set_config('wholesale.amendment_id',aid::text,true);
 rev:=public.save_shop_state(p_expected,s.data);
 perform set_config('wholesale.amendment_id','',true);return rev;
end$$;
revoke all on function public.amend_shop_transaction(bigint,text,text,jsonb,text)from public,anon;
grant execute on function public.amend_shop_transaction(bigint,text,text,jsonb,text)to authenticated;


--3.3 explicit human-review policy. Additive, rerunnable; no financial snapshot/ID changes.
alter table public.message_outbox add column if not exists reviewed_by uuid references auth.users(id);
alter table public.message_outbox add column if not exists reviewed_at timestamptz;
update public.shop_message_settings set data=data||'{"automatic":false,"reviewRequired":true}'::jsonb,revision=revision+1
where data->'automatic' is distinct from 'false'::jsonb or data->'reviewRequired' is distinct from 'true'::jsonb;
create or replace function public.save_message_settings(p_expected bigint,p_data jsonb)returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare m public.shop_members;r public.shop_message_settings;x jsonb;
begin
 if p_data->'automatic' is distinct from 'false'::jsonb then raise exception 'REVIEW_REQUIRED: unattended sending is disabled';end if;
 p_data:=p_data||'{"reviewRequired":true}'::jsonb;
 if not public.device_allowed()then raise exception 'Device revoked';end if;select * into m from shop_members where user_id=auth.uid();if m.role is distinct from 'admin'then raise exception 'Admin only';end if;
 if jsonb_typeof(p_data)<>'object'or not(p_data ?& array['language','automatic','channels','events','templates'])or pg_column_size(p_data)>12000 or p_data->>'language'not in('te','en')or jsonb_typeof(p_data->'automatic')<>'boolean'or jsonb_typeof(p_data->'channels')<>'array'or jsonb_typeof(p_data->'events')<>'array'or jsonb_typeof(p_data->'templates')<>'object'then raise exception 'Invalid message settings';end if;
 if jsonb_array_length(p_data->'channels')>2 or jsonb_array_length(p_data->'events')>6 then raise exception 'Too many message options';end if;
 for x in select value from jsonb_each(p_data->'templates')loop if jsonb_typeof(x)<>'string'or length(x#>>'{}')>2000 then raise exception 'Invalid preferred template';end if;end loop;
 for x in select * from jsonb_array_elements(p_data->'channels')loop if x#>>'{}'not in('sms','whatsapp')then raise exception 'Invalid channel';end if;end loop;
 for x in select * from jsonb_array_elements(p_data->'events')loop if x#>>'{}'not in('purchase','order','payment','status','refund','return')then raise exception 'Invalid event';end if;end loop;
 insert into shop_message_settings(shop_id)values(m.shop_id)on conflict do nothing;select * into r from shop_message_settings where shop_id=m.shop_id for update;
 if r.revision<>p_expected and not(p_expected=0 and r.revision=1)then raise exception 'SETTINGS_CONFLICT';end if;
 update shop_message_settings set data=p_data,revision=revision+1 where shop_id=m.shop_id;
end$$;

-- Old function is disabled too, so an old unattended Edge deployment cannot dispatch.
create or replace function public.claim_outbox(p_shop uuid,p_id uuid,p_phone text,p_body text)returns boolean
language plpgsql security definer set search_path=public,pg_temp as $$
begin raise exception 'REVIEW_REQUIRED: upgrade activity-messages and approve each message';end$$;
create or replace function public.claim_reviewed_outbox(p_shop uuid,p_id uuid,p_phone text,p_body text,p_reviewer uuid)returns boolean
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if p_reviewer is null or not exists(select 1 from shop_members where user_id=p_reviewer and shop_id=p_shop)then raise exception 'Authorized reviewer required';end if;
 if p_body is null or length(trim(p_body))not between 1 and 1500 then raise exception 'Reviewed message required';end if;
 update message_outbox o set status='sending',recipient=p_phone,body=p_body,reviewed_by=p_reviewer,reviewed_at=now(),detail='Human-reviewed dispatch claimed; no automatic retry'
 where o.id=p_id and o.shop_id=p_shop and o.status='draft'and exists(
 select 1 from party_contact_links l join shop_contacts c on c.id=l.contact_id and c.shop_id=l.shop_id
 where l.shop_id=o.shop_id and l.party_type=o.party_type and l.party_id=o.party_id and l.phone=p_phone
 and c.phones @> jsonb_build_array(p_phone)
 and case o.channel when 'sms'then l.consent_sms when 'whatsapp'then l.consent_whatsapp else false end);
 return found;
end$$;
revoke all on function public.claim_reviewed_outbox(uuid,uuid,text,text,uuid)from public,anon,authenticated;
grant execute on function public.claim_reviewed_outbox(uuid,uuid,text,text,uuid)to service_role;


--011: Add the optional Rose Family style. Existing financial functions/data/RLS are untouched.
-- Apply only after001-010. CREATE OR REPLACE preserves signatures and existing grants.
-- Both functions retain membership, Admin, revocation, validation and revision checks.
create or replace function public.save_member_preferences(p_owner text,p_expected bigint,p_patch jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare m public.shop_members;r public.member_preferences;k text;w jsonb;seen text[]:='{}';
begin
 if not public.device_allowed() then raise exception 'Device access revoked';end if;
 select * into m from public.shop_members where user_id=auth.uid();if not found or (m.role<>'admin' and m.owner_id<>p_owner)then raise exception 'FORBIDDEN';end if;
 if not exists(select 1 from public.shop_state s,jsonb_array_elements(s.data->'owners')o where s.shop_id=m.shop_id and o->>'id'=p_owner and not coalesce((o->>'archived')::boolean,false))then raise exception 'Profile missing or archived';end if;
 if jsonb_typeof(p_patch)<>'object' or pg_column_size(p_patch)>16000 then raise exception 'Invalid preferences';end if;
 for k in select jsonb_object_keys(p_patch)loop
  if jsonb_typeof(p_patch->k)='null' then raise exception 'Invalid null preference';end if;
  if k not in('lang','dashboard','pins','theme','dark','accent','glass','themeMode','display','accessibility','homeScreen')then raise exception 'Unknown preference';end if;
  if m.role<>'admin' and k in('theme','dark','accent','glass','themeMode','display')then raise exception 'Only Admin changes appearance';end if;
 end loop;
 if p_patch ? 'lang' and p_patch->>'lang' not in('en','te','mix')then raise exception 'Invalid language';end if;
 if p_patch ? 'theme' and p_patch->>'theme' not in('glass','ember','teal','classic','rose')then raise exception 'Invalid theme';end if;
 if p_patch ? 'dark' and jsonb_typeof(p_patch->'dark')<>'boolean'then raise exception 'Invalid appearance';end if;
 if p_patch ? 'accent' and p_patch->>'accent' !~ '^#[0-9A-Fa-f]{6}$'then raise exception 'Invalid accent';end if;
 if p_patch ? 'glass' and (jsonb_typeof(p_patch->'glass')<>'number' or (p_patch->>'glass')::numeric not between 0 and 100)then raise exception 'Invalid glass intensity';end if;
 if p_patch ? 'dashboard' then
  if jsonb_typeof(p_patch->'dashboard')<>'array' or jsonb_array_length(p_patch->'dashboard')>7 then raise exception 'Invalid dashboard';end if;
  for w in select * from jsonb_array_elements(p_patch->'dashboard')loop
   if w->>'id' not in('briefing','totals','stock','deliveries','tasks','activity','chart') or w->>'id'=any(seen) or w->>'size' not in('small','medium','large','wide') or not(w?'id' and w?'size')then raise exception 'Invalid widget';end if;seen:=array_append(seen,w->>'id');
  end loop;
 end if;
 if p_patch ? 'dashboard' then select jsonb_set(p_patch,'{dashboard}',coalesce(jsonb_agg(case when x->>'size'='wide' then jsonb_set(x,'{size}','"large"')else x end),'[]')) into p_patch from jsonb_array_elements(p_patch->'dashboard')x;end if;
 if p_patch ? 'themeMode' and p_patch->>'themeMode' not in('light','dark','auto')then raise exception 'Invalid theme mode';end if;
 if p_patch ? 'homeScreen' and p_patch->>'homeScreen' not in('dashboard','purchases','orders','ideas','reminders')then raise exception 'Invalid home screen';end if;
 if p_patch ? 'accessibility' then
  if jsonb_typeof(p_patch->'accessibility')<>'object' then raise exception 'Invalid accessibility';end if;
  for k in select jsonb_object_keys(p_patch->'accessibility')loop
   if k not in('fontScale','contrast','reducedMotion') or jsonb_typeof(p_patch->'accessibility'->k)='null' then raise exception 'Invalid accessibility';end if;
   if k='fontScale' then if jsonb_typeof(p_patch->'accessibility'->k)<>'number' or (p_patch->'accessibility'->>k)::numeric not between 1 and 1.4 then raise exception 'Invalid font size';end if;
   elsif jsonb_typeof(p_patch->'accessibility'->k)<>'boolean' then raise exception 'Invalid accessibility';end if;
  end loop;
 end if;
 if p_patch ? 'display' then
  if jsonb_typeof(p_patch->'display')<>'object' then raise exception 'Invalid display';end if;
  for k in select jsonb_object_keys(p_patch->'display')loop
   if k not in('buttons','density','background','radius','blur','opacity')or jsonb_typeof(p_patch->'display'->k)<>'string' then raise exception 'Invalid display';end if;
   if k='buttons'and p_patch->'display'->>k not in('pill','rounded','square','outline')then raise exception 'Invalid buttons';end if;
   if k='density'and p_patch->'display'->>k not in('comfortable','compact','spacious')then raise exception 'Invalid density';end if;
   if k='radius'and p_patch->'display'->>k not in('12','20','28')then raise exception 'Invalid radius';end if;
   if k='blur'and p_patch->'display'->>k not in('0','8','18','26')then raise exception 'Invalid blur';end if;
   if k='opacity'and p_patch->'display'->>k not in('80','90','100')then raise exception 'Invalid opacity';end if;
   if k='background'and p_patch->'display'->>k not in('plain','gradient')then raise exception 'Invalid background';end if;
  end loop;
 end if;
 if p_patch ? 'pins' and (jsonb_typeof(p_patch->'pins')<>'array' or jsonb_array_length(p_patch->'pins')>15)then raise exception 'Invalid tabs';end if;
 insert into public.member_preferences(shop_id,owner_id)values(m.shop_id,p_owner)on conflict do nothing;
 select * into r from public.member_preferences where shop_id=m.shop_id and owner_id=p_owner for update;
 if r.revision<>p_expected then raise exception 'PREFERENCE_CONFLICT: reload before saving';end if;
 update public.member_preferences set prefs=prefs||p_patch,revision=revision+1,updated_at=now(),admin_changed_at=case when m.role='admin' then now() else admin_changed_at end where shop_id=m.shop_id and owner_id=p_owner returning * into r;
 return to_jsonb(r);
end;$$;


create or replace function public.manage_device(p_id uuid,p_revoke boolean default false,p_overrides jsonb default '{}'::jsonb) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare m public.shop_members;k text;
begin
 if not public.device_allowed()then raise exception 'Device access revoked';end if;
 select * into m from public.shop_members where user_id=auth.uid();if not found or m.role<>'admin' then raise exception 'Admin only';end if;
 if jsonb_typeof(p_overrides)<>'object' or pg_column_size(p_overrides)>2000 then raise exception 'Invalid device settings';end if;
 for k in select jsonb_object_keys(p_overrides)loop if k not in('theme','dark','accent','glass','themeMode','display')or jsonb_typeof(p_overrides->k)='null'then raise exception 'Only device appearance overrides are supported';end if;end loop;
 if p_overrides ? 'theme' and p_overrides->>'theme' not in('glass','ember','teal','classic','rose')then raise exception 'Invalid theme';end if;
 if p_overrides ? 'dark' and jsonb_typeof(p_overrides->'dark')<>'boolean'then raise exception 'Invalid appearance';end if;
 if p_overrides ? 'accent' and p_overrides->>'accent' !~ '^#[0-9A-Fa-f]{6}$'then raise exception 'Invalid accent';end if;
 if p_overrides ? 'glass' and (jsonb_typeof(p_overrides->'glass')<>'number' or (p_overrides->>'glass')::numeric not between 0 and 100)then raise exception 'Invalid glass intensity';end if;
 if p_overrides?'themeMode'and p_overrides->>'themeMode'not in('light','dark','auto')then raise exception 'Invalid theme mode';end if;
 if p_overrides ? 'display' then
  if jsonb_typeof(p_overrides->'display')<>'object' then raise exception 'Invalid display';end if;
  for k in select jsonb_object_keys(p_overrides->'display')loop
   if k not in('buttons','density','background','radius','blur','opacity')or jsonb_typeof(p_overrides->'display'->k)<>'string' then raise exception 'Invalid display';end if;
   if k='buttons'and p_overrides->'display'->>k not in('pill','rounded','square','outline')then raise exception 'Invalid buttons';end if;
   if k='density'and p_overrides->'display'->>k not in('comfortable','compact','spacious')then raise exception 'Invalid density';end if;
   if k='radius'and p_overrides->'display'->>k not in('12','20','28')then raise exception 'Invalid radius';end if;
   if k='blur'and p_overrides->'display'->>k not in('0','8','18','26')then raise exception 'Invalid blur';end if;
   if k='opacity'and p_overrides->'display'->>k not in('80','90','100')then raise exception 'Invalid opacity';end if;
   if k='background'and p_overrides->'display'->>k not in('plain','gradient')then raise exception 'Invalid background';end if;
  end loop;
 end if;
 update public.connected_devices set revoked=p_revoke,overrides=p_overrides where id=p_id and shop_id=m.shop_id;
 if not found then raise exception 'Device missing';end if;
end;$$;


notify pgrst, 'reload schema';

-- 012: Ecosystem command intelligence (additive, backward-compatible).
-- Apply only after 001-011. CREATE OR REPLACE preserves signatures/grants/data.
-- 1) save_member_preferences: allow the four new dashboard widget ids (max 11 widgets).
--    Function body is the 011 version with only the widget allowlist/limit changed.
-- 2) save_shop_state: validate the optional commandDrafts / learnedAliases /
--    partialDeliveries arrays that the app now stores inside the existing
--    shop_state snapshot (same pattern as returns/refunds). Older clients that
--    omit these keys keep working unchanged; drafts are never financial rows.
create or replace function public.save_member_preferences(p_owner text,p_expected bigint,p_patch jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare m public.shop_members;r public.member_preferences;k text;w jsonb;seen text[]:='{}';
begin
 if not public.device_allowed() then raise exception 'Device access revoked';end if;
 select * into m from public.shop_members where user_id=auth.uid();if not found or (m.role<>'admin' and m.owner_id<>p_owner)then raise exception 'FORBIDDEN';end if;
 if not exists(select 1 from public.shop_state s,jsonb_array_elements(s.data->'owners')o where s.shop_id=m.shop_id and o->>'id'=p_owner and not coalesce((o->>'archived')::boolean,false))then raise exception 'Profile missing or archived';end if;
 if jsonb_typeof(p_patch)<>'object' or pg_column_size(p_patch)>16000 then raise exception 'Invalid preferences';end if;
 for k in select jsonb_object_keys(p_patch)loop
  if jsonb_typeof(p_patch->k)='null' then raise exception 'Invalid null preference';end if;
  if k not in('lang','dashboard','pins','theme','dark','accent','glass','themeMode','display','accessibility','homeScreen')then raise exception 'Unknown preference';end if;
  if m.role<>'admin' and k in('theme','dark','accent','glass','themeMode','display')then raise exception 'Only Admin changes appearance';end if;
 end loop;
 if p_patch ? 'lang' and p_patch->>'lang' not in('en','te','mix')then raise exception 'Invalid language';end if;
 if p_patch ? 'theme' and p_patch->>'theme' not in('glass','ember','teal','classic','rose')then raise exception 'Invalid theme';end if;
 if p_patch ? 'dark' and jsonb_typeof(p_patch->'dark')<>'boolean'then raise exception 'Invalid appearance';end if;
 if p_patch ? 'accent' and p_patch->>'accent' !~ '^#[0-9A-Fa-f]{6}$'then raise exception 'Invalid accent';end if;
 if p_patch ? 'glass' and (jsonb_typeof(p_patch->'glass')<>'number' or (p_patch->>'glass')::numeric not between 0 and 100)then raise exception 'Invalid glass intensity';end if;
 if p_patch ? 'dashboard' then
  if jsonb_typeof(p_patch->'dashboard')<>'array' or jsonb_array_length(p_patch->'dashboard')>11 then raise exception 'Invalid dashboard';end if;
  for w in select * from jsonb_array_elements(p_patch->'dashboard')loop
   if w->>'id' not in('briefing','totals','stock','deliveries','tasks','activity','chart','todayDeliveries','upcomingPayments','upcomingOrders','rateTracker') or w->>'id'=any(seen) or w->>'size' not in('small','medium','large','wide') or not(w?'id' and w?'size')then raise exception 'Invalid widget';end if;seen:=array_append(seen,w->>'id');
  end loop;
 end if;
 if p_patch ? 'dashboard' then select jsonb_set(p_patch,'{dashboard}',coalesce(jsonb_agg(case when x->>'size'='wide' then jsonb_set(x,'{size}','"large"')else x end),'[]')) into p_patch from jsonb_array_elements(p_patch->'dashboard')x;end if;
 if p_patch ? 'themeMode' and p_patch->>'themeMode' not in('light','dark','auto')then raise exception 'Invalid theme mode';end if;
 if p_patch ? 'homeScreen' and p_patch->>'homeScreen' not in('dashboard','purchases','orders','ideas','reminders')then raise exception 'Invalid home screen';end if;
 if p_patch ? 'accessibility' then
  if jsonb_typeof(p_patch->'accessibility')<>'object' then raise exception 'Invalid accessibility';end if;
  for k in select jsonb_object_keys(p_patch->'accessibility')loop
   if k not in('fontScale','contrast','reducedMotion') or jsonb_typeof(p_patch->'accessibility'->k)='null' then raise exception 'Invalid accessibility';end if;
   if k='fontScale' then if jsonb_typeof(p_patch->'accessibility'->k)<>'number' or (p_patch->'accessibility'->>k)::numeric not between 1 and 1.4 then raise exception 'Invalid font size';end if;
   elsif jsonb_typeof(p_patch->'accessibility'->k)<>'boolean' then raise exception 'Invalid accessibility';end if;
  end loop;
 end if;
 if p_patch ? 'display' then
  if jsonb_typeof(p_patch->'display')<>'object' then raise exception 'Invalid display';end if;
  for k in select jsonb_object_keys(p_patch->'display')loop
   if k not in('buttons','density','background','radius','blur','opacity')or jsonb_typeof(p_patch->'display'->k)<>'string' then raise exception 'Invalid display';end if;
   if k='buttons'and p_patch->'display'->>k not in('pill','rounded','square','outline')then raise exception 'Invalid buttons';end if;
   if k='density'and p_patch->'display'->>k not in('comfortable','compact','spacious')then raise exception 'Invalid density';end if;
   if k='radius'and p_patch->'display'->>k not in('12','20','28')then raise exception 'Invalid radius';end if;
   if k='blur'and p_patch->'display'->>k not in('0','8','18','26')then raise exception 'Invalid blur';end if;
   if k='opacity'and p_patch->'display'->>k not in('80','90','100')then raise exception 'Invalid opacity';end if;
   if k='background'and p_patch->'display'->>k not in('plain','gradient')then raise exception 'Invalid background';end if;
  end loop;
 end if;
 if p_patch ? 'pins' and (jsonb_typeof(p_patch->'pins')<>'array' or jsonb_array_length(p_patch->'pins')>15)then raise exception 'Invalid tabs';end if;
 insert into public.member_preferences(shop_id,owner_id)values(m.shop_id,p_owner)on conflict do nothing;
 select * into r from public.member_preferences where shop_id=m.shop_id and owner_id=p_owner for update;
 if r.revision<>p_expected then raise exception 'PREFERENCE_CONFLICT: reload before saving';end if;
 update public.member_preferences set prefs=prefs||p_patch,revision=revision+1,updated_at=now(),admin_changed_at=case when m.role='admin' then now() else admin_changed_at end where shop_id=m.shop_id and owner_id=p_owner returning * into r;
 return to_jsonb(r);
end;$$;

-- Function body is the 009 version with only the 012 validation block added
-- before the existing stock validation. All financial/append-only checks retained.
create or replace function public.save_shop_state(p_expected bigint,p_data jsonb) returns bigint
language plpgsql security definer set search_path=public,pg_temp as $$
declare m public.shop_members; s public.shop_state; k text; e jsonb; oldrow jsonb; source jsonb;
begin
 if not public.device_allowed()then raise exception 'Device access revoked';end if;
 select * into m from public.shop_members where user_id=auth.uid();
 if not found then raise exception 'FORBIDDEN'; end if;
 select * into s from public.shop_state where shop_id=m.shop_id for update;
 if not found then raise exception 'Shop missing';end if;
 if s.revision<>p_expected then raise exception 'CONFLICT: refresh cloud before retrying';end if;
 if s.data is null and m.role<>'admin' then raise exception 'Admin must initialize shop';end if;
 if pg_column_size(p_data)>8000000 then raise exception 'Snapshot too large; store bills in Storage';end if;
 if jsonb_typeof(p_data->'business') is distinct from 'object' then raise exception 'Business required';end if;
 foreach k in array array['owners','products','vendors','customers','purchases','orders','payments','expenses','deliveries','reminders','documents','activity','notifications','monthlySummaries','inventoryMovements','villages'] loop
  if jsonb_typeof(p_data->k) is distinct from 'array' then raise exception 'Invalid array: %',k;end if;
 end loop;
 if jsonb_array_length(p_data->'owners')<1 or jsonb_array_length(p_data->'owners')>50 or not exists(select 1 from jsonb_array_elements(p_data->'owners')o where o->>'role'='admin' and not coalesce((o->>'archived')::boolean,false))then raise exception 'Keep an active Admin; maximum 50 profiles';end if;
 if s.data is not null and exists(select 1 from jsonb_array_elements(s.data->'owners')o where not exists(select 1 from jsonb_array_elements(p_data->'owners')n where n->>'id'=o->>'id'))then raise exception 'Archive profiles; never remove historical identities';end if;
 if exists(select 1 from jsonb_array_elements(p_data->'owners')o where o->>'id' is null or o->>'id' !~ '^[a-zA-Z0-9_-]+$' or o->>'role' not in('owner','admin'))or (select count(distinct o->>'id')from jsonb_array_elements(p_data->'owners')o)<>jsonb_array_length(p_data->'owners')then raise exception 'Invalid or duplicate profile';end if;
 if m.role<>'admin' and (s.data->'owners' is distinct from p_data->'owners' or s.data->'business' is distinct from p_data->'business') then raise exception 'Admin-only settings';end if;
 foreach k in array array['payments','expenses'] loop
  for e in select * from jsonb_array_elements(p_data->k) loop
   if jsonb_typeof(e->'amount') is distinct from 'number' or (e->>'amount')::numeric <= 0 then raise exception 'Invalid amount';end if;
  end loop;
 end loop;
 for e in select * from jsonb_array_elements(p_data->'purchases') loop
  foreach k in array array['boxes','weightPerBox','ratePerKg','totalWeight','totalAmount'] loop
   if jsonb_typeof(e->k) is distinct from 'number' or (e->>k)::numeric<=0 then raise exception 'Invalid purchase field: %',k;end if;
  end loop;
  if round((e->>'boxes')::numeric*(e->>'weightPerBox')::numeric,2)<>(e->>'totalWeight')::numeric or round((e->>'totalWeight')::numeric*(e->>'ratePerKg')::numeric,2)+coalesce((e->>'taxAmount')::numeric,0)<>(e->>'totalAmount')::numeric then raise exception 'Purchase totals mismatch';end if;
  if not exists(select 1 from jsonb_array_elements(p_data->'vendors') v where v->>'id'=e->>'vendorId') or not exists(select 1 from jsonb_array_elements(p_data->'products') v where v->>'id'=e->>'productId') then raise exception 'Purchase reference missing';end if;
 end loop;
 for e in select * from jsonb_array_elements(p_data->'orders') loop
  foreach k in array array['quantity','rate','totalAmount'] loop
   if jsonb_typeof(e->k) is distinct from 'number' or (e->>k)::numeric<=0 then raise exception 'Invalid order field';end if;
  end loop;
  if round((e->>'quantity')::numeric*(e->>'rate')::numeric,2)+coalesce((e->>'taxAmount')::numeric,0)<>(e->>'totalAmount')::numeric then raise exception 'Order totals mismatch';end if;
  if not exists(select 1 from jsonb_array_elements(p_data->'customers') v where v->>'id'=e->>'customerId') or not exists(select 1 from jsonb_array_elements(p_data->'products') v where v->>'id'=e->>'productId') then raise exception 'Order reference missing';end if;
 end loop;
 for e in select * from jsonb_array_elements(p_data->'payments') loop
  if e->>'partyType'='vendor' then
   if not exists(select 1 from jsonb_array_elements(p_data->'vendors')v where v->>'id'=e->>'partyId') then raise exception 'Payment vendor missing';end if;
  elsif e->>'partyType'='customer' then
   if not exists(select 1 from jsonb_array_elements(p_data->'customers')v where v->>'id'=e->>'partyId') then raise exception 'Payment customer missing';end if;
  else raise exception 'Payment party type missing';end if;
 end loop;
 -- Append-only financial history for ordinary owners; admin restores remain explicit.
 if m.role<>'admin' and s.data is not null then
  foreach k in array array['purchases','payments','expenses','inventoryMovements','returns','refunds'] loop
   for oldrow in select * from jsonb_array_elements(coalesce(s.data->k,'[]'::jsonb)) loop
    if not exists(select 1 from jsonb_array_elements(coalesce(p_data->k,'[]'::jsonb))n where n->>'id'=oldrow->>'id' and n=oldrow)then
      if not exists(select 1 from public.transaction_edits a,jsonb_array_elements(coalesce(p_data->k,'[]'))n where a.id::text=current_setting('wholesale.amendment_id',true) and a.shop_id=m.shop_id and a.user_id=auth.uid() and a.kind=k and a.record_id=oldrow->>'id' and a.before_data=oldrow and a.after_data=n)then raise exception 'Financial history immutable; use return/refund/correction';end if;
    end if;
   end loop;
  end loop;
  for oldrow in select * from jsonb_array_elements(s.data->'orders')loop
   select n into e from jsonb_array_elements(p_data->'orders')n where n->>'id'=oldrow->>'id';
   if e is null or (oldrow->>'status' in('delivered','cancelled') and e<>oldrow)then raise exception 'Order financial values immutable';end if;
   if (e-'status')<>(oldrow-'status') and not exists(select 1 from public.transaction_edits a where a.id::text=current_setting('wholesale.amendment_id',true) and a.shop_id=m.shop_id and a.user_id=auth.uid() and a.kind='orders' and a.record_id=oldrow->>'id' and a.before_data=oldrow and a.after_data=e)then raise exception 'Order financial values immutable';end if;
  end loop;
 end if;
 foreach k in array array['returns','refunds']loop
  if p_data ? k and jsonb_typeof(p_data->k)<>'array' then raise exception 'Invalid correction array';end if;
  for e in select * from jsonb_array_elements(coalesce(p_data->k,'[]'::jsonb)) loop
   if jsonb_typeof(e->'amount') is distinct from 'number' or (e->>'amount')::numeric<=0 then raise exception 'Invalid correction amount';end if;
   if k='returns' then
    if jsonb_typeof(e->'quantity') is distinct from 'number' or (e->>'quantity')::numeric<=0 then raise exception 'Invalid return quantity';end if;
    if e->>'kind' not in('purchase','order')then raise exception 'Invalid return kind';end if;
    select n into source from jsonb_array_elements(p_data->case when e->>'kind'='purchase' then 'purchases' else 'orders' end)n where n->>'id'=e->>'sourceId';
    if source is null then raise exception 'Return source missing';end if;
    if (select sum((n->>'quantity')::numeric) from jsonb_array_elements(p_data->'returns')n where n->>'sourceId'=e->>'sourceId' and n->>'kind'=e->>'kind')>coalesce((source->>'totalWeight')::numeric,(source->>'quantity')::numeric) then raise exception 'Excess return quantity';end if;
    if (select sum((n->>'amount')::numeric) from jsonb_array_elements(p_data->'returns')n where n->>'sourceId'=e->>'sourceId' and n->>'kind'=e->>'kind')>(source->>'totalAmount')::numeric then raise exception 'Excess return credit';end if;
   end if;
  end loop;
 end loop;
 -- 012: optional command-intelligence arrays inside the same synced snapshot.
 if p_data ? 'commandDrafts' and jsonb_typeof(p_data->'commandDrafts')<>'array' then raise exception 'Invalid commandDrafts';end if;
 for e in select * from jsonb_array_elements(coalesce(p_data->'commandDrafts','[]'::jsonb)) loop
  if jsonb_typeof(e->'draft')<>'object' or e->>'tool' is null or e->>'tool'='' or jsonb_typeof(e->'missing')<>'array' then raise exception 'Invalid commandDrafts entry';end if;
 end loop;
 if p_data ? 'learnedAliases' and jsonb_typeof(p_data->'learnedAliases')<>'array' then raise exception 'Invalid learnedAliases';end if;
 for e in select * from jsonb_array_elements(coalesce(p_data->'learnedAliases','[]'::jsonb)) loop
  if e->>'kind' not in('vendor','customer','product') or coalesce(e->>'entityId',e->>'partyId') is null or length(trim(coalesce(e->>'name','')))=0 then raise exception 'Invalid learnedAliases entry';end if;
 end loop;
 if p_data ? 'partialDeliveries' and jsonb_typeof(p_data->'partialDeliveries')<>'array' then raise exception 'Invalid partialDeliveries';end if;
 -- Stock validation includes reservations and return movements, so concurrent saves cannot overdraw.
 for e in select jsonb_build_object('productId',x->>'productId','total',sum(case when x->>'type' in ('purchase_in','return_in','adjust') then (x->>'qtyKg')::numeric when x->>'type' in ('delivery_out','damage_out') then -(x->>'qtyKg')::numeric else 0 end),'reserved',sum(case when x->>'type'='order_reserve' then (x->>'qtyKg')::numeric when x->>'type' in ('delivery_out','cancel_release') then -(x->>'qtyKg')::numeric else 0 end)) from jsonb_array_elements(p_data->'inventoryMovements')x group by x->>'productId' loop
  if (e->>'total')::numeric < -0.001 or (e->>'reserved')::numeric < -0.001 or (e->>'total')::numeric<(e->>'reserved')::numeric-0.001 then raise exception 'Insufficient stock/reservation mismatch';end if;
 end loop;
 update public.shop_state set data=p_data,revision=revision+1,updated_at=now() where shop_id=m.shop_id returning revision into p_expected;
 insert into public.shop_audit(shop_id,user_id,owner_id,revision)values(m.shop_id,auth.uid(),m.owner_id,p_expected);
 return p_expected;
end;$$;

revoke all on function public.save_member_preferences(text,bigint,jsonb) from public,anon;
grant execute on function public.save_member_preferences(text,bigint,jsonb) to authenticated;
revoke all on function public.save_shop_state(bigint,jsonb) from public,anon;
grant execute on function public.save_shop_state(bigint,jsonb) to authenticated;

notify pgrst, 'reload schema';

-- 013: Profile/history upgrade (from supabase/migrations/013_profile_history.sql).
-- 3.5 profile/history upgrade. Run after 012; safe to rerun.
-- Additive only: member voice/navigation preferences, shop navigation default,
-- contacts provenance columns, and bounded audit snapshot validation.

alter table public.shop_contacts
 add column if not exists source_device_id text,
 add column if not exists source_device_name text,
 add column if not exists source_platform text,
 add column if not exists source_owner_id text,
 add column if not exists imported_at timestamptz not null default now();

create or replace function public.import_shop_contacts(p_contacts jsonb)returns integer
language plpgsql security definer set search_path=public,pg_temp as $$
declare m public.shop_members;c jsonb;n integer:=0;fp text;ph jsonb;
begin
 if not public.device_allowed()then raise exception 'Device revoked';end if;
 select * into m from shop_members where user_id=auth.uid();if not found then raise exception 'FORBIDDEN';end if;
 if jsonb_typeof(p_contacts)<>'array'or jsonb_array_length(p_contacts)>100 or pg_column_size(p_contacts)>150000 then raise exception 'Import at most100 contacts per batch';end if;
 for c in select * from jsonb_array_elements(p_contacts)loop
 if jsonb_typeof(c->'name')is distinct from 'string' or length(trim(c->>'name')) not between 1 and 160 or c->>'name'is null or jsonb_typeof(c->'phones')<>'array'or jsonb_array_length(c->'phones')>15 then raise exception 'Invalid contact';end if;
 for ph in select * from jsonb_array_elements(c->'phones')loop if jsonb_typeof(ph)<>'string'or length(ph#>>'{}')>40 then raise exception 'Invalid phone';end if;end loop;
 if (c?'sourceDeviceId') and jsonb_typeof(c->'sourceDeviceId')<>'null' and (jsonb_typeof(c->'sourceDeviceId')<>'string' or length(c->>'sourceDeviceId')>120)then raise exception 'Invalid sourceDeviceId';end if;
 if (c?'sourceDeviceName') and jsonb_typeof(c->'sourceDeviceName')<>'null' and (jsonb_typeof(c->'sourceDeviceName')<>'string' or length(c->>'sourceDeviceName')>160)then raise exception 'Invalid sourceDeviceName';end if;
 if (c?'sourcePlatform') and jsonb_typeof(c->'sourcePlatform')<>'null' and (jsonb_typeof(c->'sourcePlatform')<>'string' or length(c->>'sourcePlatform')>60)then raise exception 'Invalid sourcePlatform';end if;
 if (c?'sourceOwnerId') and jsonb_typeof(c->'sourceOwnerId')<>'null' and (jsonb_typeof(c->'sourceOwnerId')<>'string' or length(c->>'sourceOwnerId')>80)then raise exception 'Invalid sourceOwnerId';end if;
 fp:=md5(lower(trim(c->>'name'))||':'||(c->'phones')::text);
 insert into shop_contacts(shop_id,name,phones,fingerprint,source_device_id,source_device_name,source_platform,source_owner_id,imported_at)
 values(m.shop_id,trim(c->>'name'),c->'phones',fp,nullif(c->>'sourceDeviceId',''),nullif(c->>'sourceDeviceName',''),nullif(c->>'sourcePlatform',''),nullif(c->>'sourceOwnerId',''),now())
 on conflict(shop_id,fingerprint)do nothing;
 n:=n+1;end loop;return n;
end$$;
revoke all on function public.import_shop_contacts(jsonb)from public,anon;
grant execute on function public.import_shop_contacts(jsonb)to authenticated;

create or replace function public.valid_nav_layout(p_layout jsonb)returns boolean
language plpgsql immutable set search_path=public,pg_temp as $$
declare k text;v jsonb;allowed text[]:=array['home','trade','accounts','schedule','records','history','contacts','settings','admin','dashboard','purchases','orders','deliveries','payments','expenses','vendors','customers','products','members','stock','scheduleCalendar','activity','reports','documents','ideas'];
begin
 if p_layout is null or jsonb_typeof(p_layout)<>'object' then return false;end if;
 foreach k in array array['sidebar','bottom','more','pins']loop
  v:=p_layout->k;
  if v is null then continue;end if;
  if jsonb_typeof(v)<>'array' or jsonb_array_length(v)>30 then return false;end if;
  if exists(select 1 from jsonb_array_elements(v)x where jsonb_typeof(x)<>'string' or not(x#>>'{}'=any(allowed)))then return false;end if;
  if (select count(distinct x#>>'{}')from jsonb_array_elements(v)x)<>jsonb_array_length(v)then return false;end if;
 end loop;
 return true;
end$$;

create or replace function public.valid_audit_fields(p_record jsonb)returns boolean
language sql immutable set search_path=public,pg_temp as $$
 select case when p_record is null or jsonb_typeof(p_record)<>'object' then true else
  coalesce(jsonb_typeof(p_record->'createdBy') in('string','null'),true)
  and coalesce(jsonb_typeof(p_record->'createdByName') in('string','null'),true)
  and coalesce(jsonb_typeof(p_record->'modifiedBy') in('string','null'),true)
  and coalesce(jsonb_typeof(p_record->'modifiedByName') in('string','null'),true)
  and coalesce(jsonb_typeof(p_record->'modifiedDeviceId') in('string','null'),true)
  and coalesce(jsonb_typeof(p_record->'modifiedDeviceName') in('string','null'),true)
  and coalesce(length(p_record->>'createdBy')<=80, true)
  and coalesce(length(p_record->>'createdByName')<=160, true)
  and coalesce(length(p_record->>'modifiedByName')<=160, true)
  and coalesce(length(p_record->>'modifiedDeviceName')<=160, true)
  and coalesce(length(p_record->>'createdDevicePlatform')<=80, true)
  and coalesce(length(p_record->>'modifiedPlatform')<=80, true)
 end
$$;
revoke all on function public.valid_nav_layout(jsonb),public.valid_audit_fields(jsonb)from public,anon,authenticated;
grant execute on function public.valid_nav_layout(jsonb),public.valid_audit_fields(jsonb)to authenticated;

-- 013 preferences: 012 body with voiceEnabled / navLayout / voiceLocale / briefingVoice allowed.

create or replace function public.save_member_preferences(p_owner text,p_expected bigint,p_patch jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare m public.shop_members;r public.member_preferences;k text;w jsonb;seen text[]:='{}';
begin
 if not public.device_allowed() then raise exception 'Device access revoked';end if;
 select * into m from public.shop_members where user_id=auth.uid();if not found or (m.role<>'admin' and m.owner_id<>p_owner)then raise exception 'FORBIDDEN';end if;
 if not exists(select 1 from public.shop_state s,jsonb_array_elements(s.data->'owners')o where s.shop_id=m.shop_id and o->>'id'=p_owner and not coalesce((o->>'archived')::boolean,false))then raise exception 'Profile missing or archived';end if;
 if jsonb_typeof(p_patch)<>'object' or pg_column_size(p_patch)>16000 then raise exception 'Invalid preferences';end if;
 for k in select jsonb_object_keys(p_patch)loop
  if jsonb_typeof(p_patch->k)='null' then raise exception 'Invalid null preference';end if;
  if k not in('lang','dashboard','pins','theme','dark','accent','glass','themeMode','display','accessibility','homeScreen','voiceEnabled','navLayout','voiceLocale','briefingVoice')then raise exception 'Unknown preference';end if;
  if m.role<>'admin' and k in('theme','dark','accent','glass','themeMode','display')then raise exception 'Only Admin changes appearance';end if;
 end loop;
 if p_patch ? 'lang' and p_patch->>'lang' not in('en','te','mix')then raise exception 'Invalid language';end if;
 if p_patch ? 'theme' and p_patch->>'theme' not in('glass','ember','teal','classic','rose')then raise exception 'Invalid theme';end if;
 if p_patch ? 'dark' and jsonb_typeof(p_patch->'dark')<>'boolean'then raise exception 'Invalid appearance';end if;
 if p_patch ? 'accent' and p_patch->>'accent' !~ '^#[0-9A-Fa-f]{6}$'then raise exception 'Invalid accent';end if;
 if p_patch ? 'glass' and (jsonb_typeof(p_patch->'glass')<>'number' or (p_patch->>'glass')::numeric not between 0 and 100)then raise exception 'Invalid glass intensity';end if;
 if p_patch ? 'dashboard' then
  if jsonb_typeof(p_patch->'dashboard')<>'array' or jsonb_array_length(p_patch->'dashboard')>11 then raise exception 'Invalid dashboard';end if;
  for w in select * from jsonb_array_elements(p_patch->'dashboard')loop
   if w->>'id' not in('briefing','totals','stock','deliveries','tasks','activity','chart','todayDeliveries','upcomingPayments','upcomingOrders','rateTracker') or w->>'id'=any(seen) or w->>'size' not in('small','medium','large','wide') or not(w?'id' and w?'size')then raise exception 'Invalid widget';end if;seen:=array_append(seen,w->>'id');
  end loop;
 end if;
 if p_patch ? 'dashboard' then select jsonb_set(p_patch,'{dashboard}',coalesce(jsonb_agg(case when x->>'size'='wide' then jsonb_set(x,'{size}','"large"')else x end),'[]')) into p_patch from jsonb_array_elements(p_patch->'dashboard')x;end if;
 if p_patch ? 'themeMode' and p_patch->>'themeMode' not in('light','dark','auto')then raise exception 'Invalid theme mode';end if;
 if p_patch ? 'homeScreen' and p_patch->>'homeScreen' not in('dashboard','purchases','orders','ideas','reminders')then raise exception 'Invalid home screen';end if;
 if p_patch ? 'accessibility' then
  if jsonb_typeof(p_patch->'accessibility')<>'object' then raise exception 'Invalid accessibility';end if;
  for k in select jsonb_object_keys(p_patch->'accessibility')loop
   if k not in('fontScale','contrast','reducedMotion') or jsonb_typeof(p_patch->'accessibility'->k)='null' then raise exception 'Invalid accessibility';end if;
   if k='fontScale' then if jsonb_typeof(p_patch->'accessibility'->k)<>'number' or (p_patch->'accessibility'->>k)::numeric not between 1 and 1.4 then raise exception 'Invalid font size';end if;
   elsif jsonb_typeof(p_patch->'accessibility'->k)<>'boolean' then raise exception 'Invalid accessibility';end if;
  end loop;
 end if;
 if p_patch ? 'display' then
  if jsonb_typeof(p_patch->'display')<>'object' then raise exception 'Invalid display';end if;
  for k in select jsonb_object_keys(p_patch->'display')loop
   if k not in('buttons','density','background','radius','blur','opacity')or jsonb_typeof(p_patch->'display'->k)<>'string' then raise exception 'Invalid display';end if;
   if k='buttons'and p_patch->'display'->>k not in('pill','rounded','square','outline')then raise exception 'Invalid buttons';end if;
   if k='density'and p_patch->'display'->>k not in('comfortable','compact','spacious')then raise exception 'Invalid density';end if;
   if k='radius'and p_patch->'display'->>k not in('12','20','28')then raise exception 'Invalid radius';end if;
   if k='blur'and p_patch->'display'->>k not in('0','8','18','26')then raise exception 'Invalid blur';end if;
   if k='opacity'and p_patch->'display'->>k not in('80','90','100')then raise exception 'Invalid opacity';end if;
   if k='background'and p_patch->'display'->>k not in('plain','gradient')then raise exception 'Invalid background';end if;
  end loop;
 end if;
 if p_patch ? 'pins' and (jsonb_typeof(p_patch->'pins')<>'array' or jsonb_array_length(p_patch->'pins')>15)then raise exception 'Invalid tabs';end if;
 if p_patch ? 'voiceEnabled' and jsonb_typeof(p_patch->'voiceEnabled')<>'boolean'then raise exception 'Invalid voiceEnabled';end if;
 if p_patch ? 'briefingVoice' and jsonb_typeof(p_patch->'briefingVoice')<>'boolean'then raise exception 'Invalid briefingVoice';end if;
 if p_patch ? 'voiceLocale' and p_patch->>'voiceLocale' not in('en-IN','te-IN','en-US','en','te')then raise exception 'Invalid voiceLocale';end if;
 if p_patch ? 'navLayout' and not public.valid_nav_layout(p_patch->'navLayout')then raise exception 'Invalid navLayout';end if;
 insert into public.member_preferences(shop_id,owner_id)values(m.shop_id,p_owner)on conflict do nothing;
 select * into r from public.member_preferences where shop_id=m.shop_id and owner_id=p_owner for update;
 if r.revision<>p_expected then raise exception 'PREFERENCE_CONFLICT: reload before saving';end if;
 update public.member_preferences set prefs=prefs||p_patch,revision=revision+1,updated_at=now(),admin_changed_at=case when m.role='admin' then now() else admin_changed_at end where shop_id=m.shop_id and owner_id=p_owner returning * into r;
 return to_jsonb(r);
end;$$;

-- 013 shop state: 012 body with bounded audit-field and navDefaults validation.
create or replace function public.save_shop_state(p_expected bigint,p_data jsonb) returns bigint
language plpgsql security definer set search_path=public,pg_temp as $$
declare m public.shop_members; s public.shop_state; k text; e jsonb; oldrow jsonb; source jsonb;
begin
 if not public.device_allowed()then raise exception 'Device access revoked';end if;
 select * into m from public.shop_members where user_id=auth.uid();
 if not found then raise exception 'FORBIDDEN'; end if;
 select * into s from public.shop_state where shop_id=m.shop_id for update;
 if not found then raise exception 'Shop missing';end if;
 if s.revision<>p_expected then raise exception 'CONFLICT: refresh cloud before retrying';end if;
 if s.data is null and m.role<>'admin' then raise exception 'Admin must initialize shop';end if;
 if pg_column_size(p_data)>8000000 then raise exception 'Snapshot too large; store bills in Storage';end if;
 if jsonb_typeof(p_data->'business') is distinct from 'object' then raise exception 'Business required';end if;
 foreach k in array array['owners','products','vendors','customers','purchases','orders','payments','expenses','deliveries','reminders','documents','activity','notifications','monthlySummaries','inventoryMovements','villages'] loop
  if jsonb_typeof(p_data->k) is distinct from 'array' then raise exception 'Invalid array: %',k;end if;
 end loop;
 if jsonb_array_length(p_data->'owners')<1 or jsonb_array_length(p_data->'owners')>50 or not exists(select 1 from jsonb_array_elements(p_data->'owners')o where o->>'role'='admin' and not coalesce((o->>'archived')::boolean,false))then raise exception 'Keep an active Admin; maximum 50 profiles';end if;
 if s.data is not null and exists(select 1 from jsonb_array_elements(s.data->'owners')o where not exists(select 1 from jsonb_array_elements(p_data->'owners')n where n->>'id'=o->>'id'))then raise exception 'Archive profiles; never remove historical identities';end if;
 if exists(select 1 from jsonb_array_elements(p_data->'owners')o where o->>'id' is null or o->>'id' !~ '^[a-zA-Z0-9_-]+$' or o->>'role' not in('owner','admin'))or (select count(distinct o->>'id')from jsonb_array_elements(p_data->'owners')o)<>jsonb_array_length(p_data->'owners')then raise exception 'Invalid or duplicate profile';end if;
 if m.role<>'admin' and (s.data->'owners' is distinct from p_data->'owners' or s.data->'business' is distinct from p_data->'business') then raise exception 'Admin-only settings';end if;
 foreach k in array array['payments','expenses'] loop
  for e in select * from jsonb_array_elements(p_data->k) loop
   if jsonb_typeof(e->'amount') is distinct from 'number' or (e->>'amount')::numeric <= 0 then raise exception 'Invalid amount';end if;
  end loop;
 end loop;
 for e in select * from jsonb_array_elements(p_data->'purchases') loop
  foreach k in array array['boxes','weightPerBox','ratePerKg','totalWeight','totalAmount'] loop
   if jsonb_typeof(e->k) is distinct from 'number' or (e->>k)::numeric<=0 then raise exception 'Invalid purchase field: %',k;end if;
  end loop;
  if round((e->>'boxes')::numeric*(e->>'weightPerBox')::numeric,2)<>(e->>'totalWeight')::numeric or round((e->>'totalWeight')::numeric*(e->>'ratePerKg')::numeric,2)+coalesce((e->>'taxAmount')::numeric,0)<>(e->>'totalAmount')::numeric then raise exception 'Purchase totals mismatch';end if;
  if not exists(select 1 from jsonb_array_elements(p_data->'vendors') v where v->>'id'=e->>'vendorId') or not exists(select 1 from jsonb_array_elements(p_data->'products') v where v->>'id'=e->>'productId') then raise exception 'Purchase reference missing';end if;
 end loop;
 for e in select * from jsonb_array_elements(p_data->'orders') loop
  foreach k in array array['quantity','rate','totalAmount'] loop
   if jsonb_typeof(e->k) is distinct from 'number' or (e->>k)::numeric<=0 then raise exception 'Invalid order field';end if;
  end loop;
  if round((e->>'quantity')::numeric*(e->>'rate')::numeric,2)+coalesce((e->>'taxAmount')::numeric,0)<>(e->>'totalAmount')::numeric then raise exception 'Order totals mismatch';end if;
  if not exists(select 1 from jsonb_array_elements(p_data->'customers') v where v->>'id'=e->>'customerId') or not exists(select 1 from jsonb_array_elements(p_data->'products') v where v->>'id'=e->>'productId') then raise exception 'Order reference missing';end if;
 end loop;
 for e in select * from jsonb_array_elements(p_data->'payments') loop
  if e->>'partyType'='vendor' then
   if not exists(select 1 from jsonb_array_elements(p_data->'vendors')v where v->>'id'=e->>'partyId') then raise exception 'Payment vendor missing';end if;
  elsif e->>'partyType'='customer' then
   if not exists(select 1 from jsonb_array_elements(p_data->'customers')v where v->>'id'=e->>'partyId') then raise exception 'Payment customer missing';end if;
  else raise exception 'Payment party type missing';end if;
 end loop;
 -- Append-only financial history for ordinary owners; admin restores remain explicit.
 if m.role<>'admin' and s.data is not null then
  foreach k in array array['purchases','payments','expenses','inventoryMovements','returns','refunds'] loop
   for oldrow in select * from jsonb_array_elements(coalesce(s.data->k,'[]'::jsonb)) loop
    if not exists(select 1 from jsonb_array_elements(coalesce(p_data->k,'[]'::jsonb))n where n->>'id'=oldrow->>'id' and n=oldrow)then
      if not exists(select 1 from public.transaction_edits a,jsonb_array_elements(coalesce(p_data->k,'[]'))n where a.id::text=current_setting('wholesale.amendment_id',true) and a.shop_id=m.shop_id and a.user_id=auth.uid() and a.kind=k and a.record_id=oldrow->>'id' and a.before_data=oldrow and a.after_data=n)then raise exception 'Financial history immutable; use return/refund/correction';end if;
    end if;
   end loop;
  end loop;
  for oldrow in select * from jsonb_array_elements(s.data->'orders')loop
   select n into e from jsonb_array_elements(p_data->'orders')n where n->>'id'=oldrow->>'id';
   if e is null or (oldrow->>'status' in('delivered','cancelled') and e<>oldrow)then raise exception 'Order financial values immutable';end if;
   if (e-'status')<>(oldrow-'status') and not exists(select 1 from public.transaction_edits a where a.id::text=current_setting('wholesale.amendment_id',true) and a.shop_id=m.shop_id and a.user_id=auth.uid() and a.kind='orders' and a.record_id=oldrow->>'id' and a.before_data=oldrow and a.after_data=e)then raise exception 'Order financial values immutable';end if;
  end loop;
 end if;
 foreach k in array array['returns','refunds']loop
  if p_data ? k and jsonb_typeof(p_data->k)<>'array' then raise exception 'Invalid correction array';end if;
  for e in select * from jsonb_array_elements(coalesce(p_data->k,'[]'::jsonb)) loop
   if jsonb_typeof(e->'amount') is distinct from 'number' or (e->>'amount')::numeric<=0 then raise exception 'Invalid correction amount';end if;
   if k='returns' then
    if jsonb_typeof(e->'quantity') is distinct from 'number' or (e->>'quantity')::numeric<=0 then raise exception 'Invalid return quantity';end if;
    if e->>'kind' not in('purchase','order')then raise exception 'Invalid return kind';end if;
    select n into source from jsonb_array_elements(p_data->case when e->>'kind'='purchase' then 'purchases' else 'orders' end)n where n->>'id'=e->>'sourceId';
    if source is null then raise exception 'Return source missing';end if;
    if (select sum((n->>'quantity')::numeric) from jsonb_array_elements(p_data->'returns')n where n->>'sourceId'=e->>'sourceId' and n->>'kind'=e->>'kind')>coalesce((source->>'totalWeight')::numeric,(source->>'quantity')::numeric) then raise exception 'Excess return quantity';end if;
    if (select sum((n->>'amount')::numeric) from jsonb_array_elements(p_data->'returns')n where n->>'sourceId'=e->>'sourceId' and n->>'kind'=e->>'kind')>(source->>'totalAmount')::numeric then raise exception 'Excess return credit';end if;
   end if;
  end loop;
 end loop;
 -- 012: optional command-intelligence arrays inside the same synced snapshot.
 if p_data ? 'commandDrafts' and jsonb_typeof(p_data->'commandDrafts')<>'array' then raise exception 'Invalid commandDrafts';end if;
 for e in select * from jsonb_array_elements(coalesce(p_data->'commandDrafts','[]'::jsonb)) loop
  if jsonb_typeof(e->'draft')<>'object' or e->>'tool' is null or e->>'tool'='' or jsonb_typeof(e->'missing')<>'array' then raise exception 'Invalid commandDrafts entry';end if;
 end loop;
 if p_data ? 'learnedAliases' and jsonb_typeof(p_data->'learnedAliases')<>'array' then raise exception 'Invalid learnedAliases';end if;
 for e in select * from jsonb_array_elements(coalesce(p_data->'learnedAliases','[]'::jsonb)) loop
  if e->>'kind' not in('vendor','customer','product') or coalesce(e->>'entityId',e->>'partyId') is null or length(trim(coalesce(e->>'name','')))=0 then raise exception 'Invalid learnedAliases entry';end if;
 end loop;
 if p_data ? 'partialDeliveries' and jsonb_typeof(p_data->'partialDeliveries')<>'array' then raise exception 'Invalid partialDeliveries';end if;
 -- 013: bounded creator/modifier/device audit snapshots and optional shop nav default.
 if p_data ? 'navDefaults' and not public.valid_nav_layout(p_data->'navDefaults')then raise exception 'Invalid navDefaults';end if;
 foreach k in array array['vendors','customers','products','purchases','orders','payments','expenses','deliveries','reminders','returns','refunds','documents','inventoryMovements'] loop
  if p_data ? k and jsonb_typeof(p_data->k)='array' then
   for e in select * from jsonb_array_elements(p_data->k)loop
    if not public.valid_audit_fields(e)then raise exception 'Invalid audit fields: %',k;end if;
   end loop;
  end if;
 end loop;
 -- Stock validation includes reservations and return movements, so concurrent saves cannot overdraw.
 for e in select jsonb_build_object('productId',x->>'productId','total',sum(case when x->>'type' in ('purchase_in','return_in','adjust') then (x->>'qtyKg')::numeric when x->>'type' in ('delivery_out','damage_out') then -(x->>'qtyKg')::numeric else 0 end),'reserved',sum(case when x->>'type'='order_reserve' then (x->>'qtyKg')::numeric when x->>'type' in ('delivery_out','cancel_release') then -(x->>'qtyKg')::numeric else 0 end)) from jsonb_array_elements(p_data->'inventoryMovements')x group by x->>'productId' loop
  if (e->>'total')::numeric < -0.001 or (e->>'reserved')::numeric < -0.001 or (e->>'total')::numeric<(e->>'reserved')::numeric-0.001 then raise exception 'Insufficient stock/reservation mismatch';end if;
 end loop;
 update public.shop_state set data=p_data,revision=revision+1,updated_at=now() where shop_id=m.shop_id returning revision into p_expected;
 insert into public.shop_audit(shop_id,user_id,owner_id,revision)values(m.shop_id,auth.uid(),m.owner_id,p_expected);
 return p_expected;
end;$$;

revoke all on function public.save_member_preferences(text,bigint,jsonb) from public,anon;
grant execute on function public.save_member_preferences(text,bigint,jsonb) to authenticated;
revoke all on function public.save_shop_state(bigint,jsonb) from public,anon;
grant execute on function public.save_shop_state(bigint,jsonb) to authenticated;

notify pgrst, 'reload schema';
