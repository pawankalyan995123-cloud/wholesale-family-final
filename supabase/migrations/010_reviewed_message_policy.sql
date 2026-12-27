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
