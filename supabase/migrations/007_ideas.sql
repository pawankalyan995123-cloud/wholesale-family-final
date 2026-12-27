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
