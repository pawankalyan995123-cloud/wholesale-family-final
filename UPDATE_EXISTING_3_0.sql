--Existing shop additive upgrade to3.3. Back up; do not provision again.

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
