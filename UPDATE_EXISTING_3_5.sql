-- Existing shop after 012 -> 013 only. Back up and verify SAME project first. No resets.
-- 013 profile/history: voice + navigation preferences, shop nav default, contacts provenance, audit snapshots.
-- Apply only after 001-012. Identical to supabase/migrations/013_profile_history.sql.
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
