--Existing shop additive upgrade to3.3. Back up; do not provision again.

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
