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
