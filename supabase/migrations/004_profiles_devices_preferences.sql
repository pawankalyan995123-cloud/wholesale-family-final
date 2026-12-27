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
