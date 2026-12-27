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
