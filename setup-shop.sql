-- Run AFTER supabase-schema.sql and AFTER creating three Auth users.
-- Replace only the 3 example email addresses below with your real owner account emails.
-- Each Auth account is mapped to a fixed profile. Owner 3 is the cloud admin.
do $$
declare a uuid; b uuid; c uuid; shop uuid;
begin
 select id into a from auth.users where lower(trim(email))=lower(trim('owner1@example.com'));
 select id into b from auth.users where lower(trim(email))=lower(trim('owner2@example.com'));
 select id into c from auth.users where lower(trim(email))=lower(trim('owner3@example.com'));
 if a is null or b is null or c is null then raise exception 'Create all three Auth users and replace the example emails first';end if;
 if a=b or b=c or a=c then raise exception 'Use three different accounts';end if;
 if exists(select 1 from public.shop_members where user_id in(a,b,c))then raise exception 'An account already has membership. Do not provision twice';end if;
 insert into public.shops(name)values('My Wholesale Shop')returning id into shop;
 insert into public.shop_members(user_id,shop_id,owner_id,role)values(a,shop,'o1','owner'),(b,shop,'o2','owner'),(c,shop,'o3','admin');
 insert into public.shop_state(shop_id)values(shop);
 raise notice 'Created shop %. Sign in as owner3 and initialize the empty shop once.',shop;
end $$;
