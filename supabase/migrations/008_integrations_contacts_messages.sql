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
