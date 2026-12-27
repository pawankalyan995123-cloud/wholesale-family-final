-- v2.1: Admin review of correction requests is enforced server-side as well as in UI.
-- No financial rows are changed by this migration. Safe to rerun.
create or replace function public.guard_correction_review() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
declare m public.shop_members; e jsonb; oldrow jsonb;
begin
 select * into m from public.shop_members where user_id=auth.uid() and shop_id=new.shop_id;
 -- SQL maintenance/service operations are not profile selection; RPC itself requires membership.
 if not found or m.role='admin' then return new;end if;
 for oldrow in select * from jsonb_array_elements(coalesce(old.data->'reminders','[]'::jsonb)) where jsonb_typeof(value->'correction')='object' loop
  if not exists(select 1 from jsonb_array_elements(coalesce(new.data->'reminders','[]'::jsonb)) n where n->>'id'=oldrow->>'id' and n=oldrow)then
   raise exception 'Admin correction review required; requests cannot be changed or deleted by members';
  end if;
 end loop;
 for e in select * from jsonb_array_elements(coalesce(new.data->'reminders','[]'::jsonb)) where jsonb_typeof(value->'correction')='object' loop
  if not exists(select 1 from jsonb_array_elements(coalesce(old.data->'reminders','[]'::jsonb))n where n->>'id'=e->>'id') then
   if e->>'status' is distinct from 'pending' or e->>'createdBy' is distinct from m.owner_id or e ? 'resolvedBy' or e ? 'resolution' then
    raise exception 'New correction must be pending and attributed to authenticated member';
   end if;
  end if;
 end loop;
 return new;
end;$$;
revoke all on function public.guard_correction_review() from public;
drop trigger if exists guard_correction_review on public.shop_state;
create trigger guard_correction_review before update on public.shop_state for each row execute function public.guard_correction_review();
