-- Enable authenticated RLS-filtered Realtime invalidation. REST polling remains fallback.
-- On hosted Supabase the publication normally exists. SQL engine tests can skip this migration.
alter table public.shop_state replica identity full;
do $$begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='shop_state')then
  alter publication supabase_realtime add table public.shop_state;
 end if;
end $$;
