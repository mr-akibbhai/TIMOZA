-- TIMOZA only. Additive hardening; preserves all IDs, records and receipts.
begin;

create function public.timoza_shape(p jsonb, fields jsonb) returns boolean
language sql immutable set search_path=public,pg_temp as $$
 select jsonb_typeof(p)='object' and not exists (
  select 1 from jsonb_each_text(fields) f
  where not (p ? f.key) or not (jsonb_typeof(p->f.key)=any(string_to_array(f.value,',')))
 );
$$;
create function public.timoza_timestamp(p text) returns boolean
language plpgsql stable set search_path=public,pg_temp as $$
begin
 if p is null or p !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$' then return false; end if;
 return isfinite(p::timestamptz);
exception when others then return false;
end $$;
create function public.timoza_task_input(p jsonb) returns boolean
language plpgsql stable set search_path=public,pg_temp as $$
begin
 if not public.timoza_shape(p,'{"title":"string","description":"string","categoryId":"string,null","priority":"string","deadline":"string","timezone":"string","labels":"array","reminderMinutes":"array"}') then return false; end if;
 if char_length(btrim(p->>'title')) not between 1 and 240 or char_length(p->>'description')>10000
  or p->>'priority' not in ('critical','high','medium','low')
  or not public.timoza_timestamp(p->>'deadline')
  or not exists(select 1 from pg_timezone_names where name=p->>'timezone')
  or jsonb_array_length(p->'labels')>20 or jsonb_array_length(p->'reminderMinutes')>20 then return false; end if;
 if p->>'categoryId' is not null then perform (p->>'categoryId')::uuid; end if;
 if exists(select 1 from jsonb_array_elements(p->'labels') v where jsonb_typeof(v)<>'string' or char_length(btrim(v#>>'{}')) not between 1 and 40) then return false; end if;
 if exists(select 1 from jsonb_array_elements(p->'reminderMinutes') v where jsonb_typeof(v)<>'number' or (v#>>'{}')::numeric not between 0 and 525600 or (v#>>'{}')::numeric<>trunc((v#>>'{}')::numeric)) then return false; end if;
 return true;
exception when others then return false;
end $$;

create function public.validate_sync_document(entity text,p jsonb) returns void
language plpgsql stable set search_path=public,pg_temp as $$
declare valid boolean:=true; r jsonb;
begin
 if not public.timoza_shape(p,'{"id":"string","userId":"string","version":"number","createdAt":"string","updatedAt":"string"}')
  or not public.timoza_timestamp(p->>'createdAt') or not public.timoza_timestamp(p->>'updatedAt')
  or (p->>'version')::numeric<1 or (p->>'version')::numeric<>trunc((p->>'version')::numeric)
 then raise exception 'Invalid document envelope'; end if;
 case entity
 when 'tasks' then
  valid:=public.timoza_task_input(p) and public.timoza_shape(p,'{"status":"string","completedAt":"string,null","archived":"boolean","deletedAt":"string,null","seriesId":"string,null","occurrenceKey":"string,null","overdueRecordedFor":"string,null"}');
  if valid then
   valid:=p->>'status' in ('open','completed','cancelled')
    and ((p->>'status'='completed')=(p->>'completedAt' is not null))
    and ((p->>'seriesId' is null)=(p->>'occurrenceKey' is null));
   if p->>'seriesId' is not null then
    perform (p->>'seriesId')::uuid;
    valid:=valid and p->>'occurrenceKey' ~ '^\d{4}-\d{2}-\d{2}$';
    perform (p->>'occurrenceKey')::date;
   end if;
   if p ? 'scheduleSuppressed' then valid:=valid and jsonb_typeof(p->'scheduleSuppressed')='boolean'; end if;
  end if;
 when 'categories' then
  valid:=public.timoza_shape(p,'{"name":"string","color":"string"}');
  if valid then valid:=char_length(btrim(p->>'name')) between 1 and 60 and p->>'color' ~ '^#[0-9a-fA-F]{6}$'; end if;
 when 'task_events' then
  valid:=public.timoza_shape(p,'{"taskId":"string","kind":"string","title":"string","detail":"string"}');
  if valid then
   perform (p->>'taskId')::uuid;
   valid:=(p->>'version')::numeric=1 and char_length(p->>'title')<=240 and char_length(p->>'detail')<=10000
    and p->>'kind' in ('created','updated','completed','reopened','cancelled','overdue','rescheduled','priority_changed','category_changed','archived','unarchived','deleted','note_added','skipped');
  end if;
 when 'task_notes' then
  valid:=public.timoza_shape(p,'{"taskId":"string,null","text":"string"}');
  if valid then
   valid:=char_length(p->>'text')<=20000;
   if p->>'taskId' is not null then perform (p->>'taskId')::uuid; end if;
  end if;
 when 'reminders' then
  valid:=public.timoza_shape(p,'{"taskId":"string","scheduledAt":"string","deliveredAt":"string,null","dismissedAt":"string,null","snoozedUntil":"string,null","kind":"string"}');
  if valid then
   perform (p->>'taskId')::uuid;
   valid:=public.timoza_timestamp(p->>'scheduledAt') and p->>'kind' in ('before','overdue');
   if p ? 'suppressedByTask' then valid:=valid and jsonb_typeof(p->'suppressedByTask')='boolean'; end if;
  end if;
 when 'recurring_series' then
  valid:=public.timoza_shape(p,'{"template":"object","rule":"object","active":"boolean","generatedThrough":"string,null"}');
  if valid then
   r:=p->'rule';
   if p->>'generatedThrough' is not null then
    if p->>'generatedThrough' !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Invalid generated date'; end if;
    perform (p->>'generatedThrough')::date;
   end if;
   valid:=public.timoza_task_input(p->'template') and public.timoza_shape(r,'{"frequency":"string","interval":"number","start":"string","end":"string,null","weekdays":"array","monthDay":"number","exceptions":"array","timezone":"string"}');
   if valid then
    valid:=r->>'frequency' in ('daily','weekly','monthly','custom')
     and (r->>'interval')::numeric between 1 and 365 and (r->>'interval')::numeric=trunc((r->>'interval')::numeric)
     and (r->>'monthDay')::numeric between 1 and 31 and (r->>'monthDay')::numeric=trunc((r->>'monthDay')::numeric)
     and public.timoza_timestamp(r->>'start') and (r->>'end' is null or (public.timoza_timestamp(r->>'end') and (r->>'end')::timestamptz >= (r->>'start')::timestamptz))
     and exists(select 1 from pg_timezone_names where name=r->>'timezone');
    if exists(select 1 from jsonb_array_elements(r->'weekdays') v where jsonb_typeof(v)<>'number' or (v#>>'{}')::numeric not between 1 and 7 or (v#>>'{}')::numeric<>trunc((v#>>'{}')::numeric)) then valid:=false; end if;
    if exists(select 1 from jsonb_array_elements(r->'exceptions') v where jsonb_typeof(v)<>'string' or (v#>>'{}') !~ '^\d{4}-\d{2}-\d{2}$') then valid:=false; end if;
   end if;
  end if;
 when 'user_settings' then
  valid:=public.timoza_shape(p,'{"theme":"string","accent":"string","timezone":"string","hour24":"boolean","dateFormat":"string","weekStart":"number","notifications":"boolean","sound":"boolean","snoozeMinutes":"number","widget":"object"}');
  if valid then
   valid:=p->>'id'=p->>'userId' and p->>'theme' in ('light','dark','system') and p->>'accent' in ('mint','violet','blue')
    and p->>'dateFormat' in ('short','medium') and (p->>'weekStart')::numeric in (0,1)
    and (p->>'snoozeMinutes')::numeric between 1 and 1440 and (p->>'snoozeMinutes')::numeric=trunc((p->>'snoozeMinutes')::numeric)
    and exists(select 1 from pg_timezone_names where name=p->>'timezone')
    and public.timoza_shape(p->'widget','{"expanded":"boolean","alwaysOnTop":"boolean","opacity":"number","startup":"boolean"}');
   if valid then
    valid:=(p->'widget'->>'opacity')::numeric between 0.35 and 1;
    if p->'widget' ? 'x' then valid:=valid and jsonb_typeof(p->'widget'->'x')='number'; end if;
    if p->'widget' ? 'y' then valid:=valid and jsonb_typeof(p->'widget'->'y')='number'; end if;
   end if;
  end if;
 else valid:=false;
 end case;
 foreach r in array array[p->'completedAt',p->'deletedAt',p->'overdueRecordedFor',p->'deliveredAt',p->'dismissedAt',p->'snoozedUntil'] loop
  if r is not null and r<>'null'::jsonb and not public.timoza_timestamp(r#>>'{}') then valid:=false; end if;
 end loop;
 if valid is distinct from true then raise exception 'Invalid % document',entity; end if;
end $$;

create function public.is_verified_owner(owner_id uuid) returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
 select owner_id=(select auth.uid()) and exists(select 1 from auth.users where id=(select auth.uid()) and email_confirmed_at is not null);
$$;
revoke all on function public.is_verified_owner(uuid) from public,anon;
grant execute on function public.is_verified_owner(uuid) to authenticated;

do $$ declare t text; begin
 foreach t in array array['profiles','categories','recurring_series','tasks','task_events','task_notes','reminders','user_settings','task_occurrences','devices','sync_operations','backup_records','push_subscriptions','notification_deliveries'] loop
  if t='profiles' then
   drop policy own_profile on public.profiles;
   create policy own_profile on public.profiles for select to authenticated using(public.is_verified_owner(id));
  else
   execute format('drop policy own_records on public.%I',t);
   execute format('create policy own_records on public.%I for select to authenticated using(public.is_verified_owner(user_id))',t);
  end if;
 end loop;
end $$;
drop policy own_push_insert on public.push_subscriptions;
drop policy own_push_update on public.push_subscriptions;
drop policy own_push_delete on public.push_subscriptions;
create policy own_push_insert on public.push_subscriptions for insert to authenticated with check(public.is_verified_owner(user_id));
create policy own_push_update on public.push_subscriptions for update to authenticated using(public.is_verified_owner(user_id)) with check(public.is_verified_owner(user_id));
create policy own_push_delete on public.push_subscriptions for delete to authenticated using(public.is_verified_owner(user_id));

create or replace function public.apply_sync_operation(p_operation_id uuid,p_entity text,p_record_id uuid,p_base_version integer,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=auth.uid(); current_doc jsonb; current_version integer; result_doc jsonb; response jsonb; existing public.sync_operations; fingerprint text; record_owner uuid;
begin
 if uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if not public.is_verified_owner(uid) then raise exception 'Email verification required' using errcode='42501'; end if;
 if p_operation_id is null or p_record_id is null or p_entity is null or p_base_version is null or p_payload is null then raise exception 'Missing sync argument'; end if;
 if p_entity not in ('tasks','categories','task_events','task_notes','reminders','recurring_series','user_settings') then raise exception 'Unsupported entity'; end if;
 if octet_length(p_payload::text)>131072 then raise exception 'Document too large'; end if;
 if p_payload->>'userId' is distinct from uid::text or p_payload->>'id' is distinct from p_record_id::text then raise exception 'Ownership mismatch' using errcode='42501'; end if;
 if p_base_version<0 then raise exception 'Invalid base version'; end if;
 fingerprint:=md5(p_entity||p_record_id::text||p_base_version::text||p_payload::text);
 perform pg_advisory_xact_lock(hashtextextended(uid::text||p_operation_id::text,0));
 select * into existing from public.sync_operations where user_id=uid and id=p_operation_id;
 if found then if existing.fingerprint<>fingerprint then raise exception 'Operation ID reused with different content'; end if; return existing.result; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_entity||p_record_id::text,0));
 execute format('select user_id from public.%I where id=$1',p_entity) into record_owner using p_record_id;
 if record_owner is not null and record_owner<>uid then raise exception 'Record unavailable' using errcode='42501'; end if;
 execute format('select payload,version from public.%I where id=$1 and user_id=$2 for update',p_entity) into current_doc,current_version using p_record_id,uid;
 if coalesce(current_version,0)<>p_base_version or (p_entity='task_events' and current_version is not null) then
  if current_doc is null then raise exception 'Record missing or inaccessible'; end if;
  return jsonb_build_object('conflict',true,'record',current_doc);
 end if;
 perform public.validate_sync_document(p_entity,p_payload);
 if p_entity='tasks' and current_doc is not null and
  (current_doc->'seriesId' is distinct from p_payload->'seriesId' or current_doc->'occurrenceKey' is distinct from p_payload->'occurrenceKey')
 then raise exception 'Occurrence identity is immutable'; end if;
 result_doc:=p_payload||jsonb_build_object('version',p_base_version+1,'updatedAt',to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));
 if current_doc is not null then result_doc:=result_doc||jsonb_build_object('createdAt',current_doc->>'createdAt'); end if;
 execute format('insert into public.%I(id,user_id,version,payload) values ($1,$2,$3,$4) on conflict(id) do update set version=excluded.version,payload=excluded.payload,updated_at=now() where %I.user_id=excluded.user_id',p_entity,p_entity) using p_record_id,uid,p_base_version+1,result_doc;
 if p_entity='tasks' and result_doc->>'seriesId' is not null then
  insert into public.task_occurrences(id,user_id,series_id,occurrence_key) values(p_record_id,uid,(result_doc->>'seriesId')::uuid,result_doc->>'occurrenceKey') on conflict(id) do nothing;
 end if;
 response:=jsonb_build_object('conflict',false,'record',result_doc);
 insert into public.sync_operations(id,user_id,entity,record_id,fingerprint,result) values(p_operation_id,uid,p_entity,p_record_id,fingerprint,response);
 return response;
end $$;

-- Profiles are derived from Auth; no metadata-supplied ownership is trusted.
create function public.create_timoza_profile() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 insert into public.profiles(id) values(new.id) on conflict(id) do nothing;
 return new;
end $$;
create trigger timoza_profile_created after insert on auth.users for each row execute function public.create_timoza_profile();
insert into public.profiles(id) select id from auth.users on conflict(id) do nothing;

revoke all on function public.timoza_shape(jsonb,jsonb), public.timoza_timestamp(text), public.timoza_task_input(jsonb), public.validate_sync_document(text,jsonb), public.create_timoza_profile() from public,anon,authenticated;
commit;
