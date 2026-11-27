-- TIMOZA sticky desk. Additive tables and compatible RPC extension.
-- No task, local-data identifier, receipt or existing policy is removed.
begin;
create table public.workspaces (
 id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade,
 version integer not null check(version>0), payload jsonb not null,
 updated_at timestamptz not null default now(), unique(id,user_id),
 check(payload->>'id'=id::text and payload->>'userId'=user_id::text and (payload->>'version')::integer=version)
);
create table public.task_cards (
 id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade,
 version integer not null check(version>0), payload jsonb not null,
 workspace_id uuid generated always as ((payload->>'workspaceId')::uuid) stored,
 updated_at timestamptz not null default now(), unique(id,user_id),
 foreign key(id,user_id) references public.tasks(id,user_id),
 foreign key(workspace_id,user_id) references public.workspaces(id,user_id),
 check(payload->>'id'=id::text and payload->>'taskId'=id::text and payload->>'userId'=user_id::text and (payload->>'version')::integer=version)
);
create index workspaces_owner_idx on public.workspaces(user_id);
create index task_cards_owner_idx on public.task_cards(user_id);
create index task_cards_workspace_idx on public.task_cards(workspace_id,user_id);
alter table public.workspaces enable row level security;
alter table public.task_cards enable row level security;
create policy own_records on public.workspaces for select to authenticated using ((select public.is_verified_owner(user_id)));
create policy own_records on public.task_cards for select to authenticated using ((select public.is_verified_owner(user_id)));
revoke all on public.workspaces,public.task_cards from public,anon,authenticated;
grant select on public.workspaces,public.task_cards to authenticated;

create function public.timoza_layout(p jsonb) returns boolean
language plpgsql immutable set search_path=public,pg_temp as $$
declare key text; n numeric;
begin
 if not public.timoza_shape(p,'{"x":"number","y":"number","width":"number","height":"number","mode":"string","minimized":"boolean","closed":"boolean"}') then return false; end if;
 if p->>'mode' not in ('compact','normal','expanded') then return false; end if;
 foreach key in array array['x','y','width','height'] loop
  n:=(p->>key)::numeric;
  if n<>trunc(n) then return false; end if;
  if key in ('x','y') and n not between 0 and 20000 then return false; end if;
  if key='width' and n not between 240 and 2400 then return false; end if;
  if key='height' and n not between 160 and 1800 then return false; end if;
 end loop;
 return true;
exception when others then return false;
end $$;

-- Retain the complete earlier validator for all existing document types.
alter function public.validate_sync_document(text,jsonb) rename to validate_sync_document_v1;
create function public.validate_sync_document(entity text,p jsonb) returns void
language plpgsql stable set search_path=public,pg_temp as $$
declare item jsonb; checklist_doc jsonb;
begin
 if entity not in ('workspaces','task_cards') then
  perform public.validate_sync_document_v1(entity,p);
 else
  if not public.timoza_shape(p,'{"id":"string","userId":"string","version":"number","createdAt":"string","updatedAt":"string","layout":"object"}')
   or not public.timoza_timestamp(p->>'createdAt') or not public.timoza_timestamp(p->>'updatedAt')
   or (p->>'version')::numeric<1 or (p->>'version')::numeric<>trunc((p->>'version')::numeric)
   or not public.timoza_layout(p->'layout') then raise exception 'Invalid sticky-note envelope'; end if;
  perform (p->>'id')::uuid; perform (p->>'userId')::uuid;
  if entity='workspaces' then
   if not public.timoza_shape(p,'{"name":"string","color":"string"}') or char_length(btrim(p->>'name')) not between 1 and 80 or p->>'color' not in ('mint','violet','blue','rose','amber') then raise exception 'Invalid workspace'; end if;
  else
   if not public.timoza_shape(p,'{"taskId":"string","workspaceId":"string,null","alwaysOnTop":"boolean"}') or p->>'taskId' is distinct from p->>'id' then raise exception 'Invalid task card'; end if;
   if p->>'workspaceId' is not null then perform (p->>'workspaceId')::uuid; end if;
  end if;
 end if;
 checklist_doc:=case when entity='tasks' then p when entity='recurring_series' then p->'template' else '{}'::jsonb end;
 if checklist_doc ? 'checklist' then
  if jsonb_typeof(checklist_doc->'checklist')<>'array' or jsonb_array_length(checklist_doc->'checklist')>100 then raise exception 'Invalid checklist'; end if;
  for item in select value from jsonb_array_elements(checklist_doc->'checklist') loop
   if not public.timoza_shape(item,'{"id":"string","text":"string","done":"boolean"}') or char_length(btrim(item->>'text')) not between 1 and 500 then raise exception 'Invalid checklist item'; end if;
   perform (item->>'id')::uuid;
  end loop;
  if (select count(*)<>count(distinct value->>'id') from jsonb_array_elements(checklist_doc->'checklist')) then raise exception 'Duplicate checklist identity'; end if;
 end if;
end $$;
revoke all on function public.timoza_layout(jsonb), public.validate_sync_document(text,jsonb), public.validate_sync_document_v1(text,jsonb) from public,anon,authenticated;

create or replace function public.apply_sync_operation(p_operation_id uuid,p_entity text,p_record_id uuid,p_base_version integer,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=auth.uid(); current_doc jsonb; current_version integer; result_doc jsonb; response jsonb; existing public.sync_operations; fingerprint text; record_owner uuid;
begin
 if uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if not public.is_verified_owner(uid) then raise exception 'Email verification required' using errcode='42501'; end if;
 if p_operation_id is null or p_record_id is null or p_entity is null or p_base_version is null or p_payload is null then raise exception 'Missing sync argument'; end if;
 if p_entity not in ('tasks','categories','task_events','task_notes','reminders','recurring_series','user_settings','workspaces','task_cards') then raise exception 'Unsupported entity'; end if;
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

commit;
