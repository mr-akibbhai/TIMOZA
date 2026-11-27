-- TIMOZA only. Additive initial migration; never run against another project.
begin;

create table public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 display_name text check (char_length(display_name)<=120),
 created_at timestamptz not null default now()
);

-- Each synchronized document has a typed local model and a versioned cloud envelope.
-- JSON preserves the same domain representation in IndexedDB, SQLite and PostgreSQL.
create table public.categories (
 id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade,
 version integer not null check(version>0), payload jsonb not null,
 updated_at timestamptz not null default now(), unique(id,user_id),
 check(payload->>'id'=id::text and payload->>'userId'=user_id::text and (payload->>'version')::integer=version),
 check(jsonb_typeof(payload->'name')='string' and char_length(payload->>'name') between 1 and 60)
);
create table public.recurring_series (
 id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade,
 version integer not null check(version>0), payload jsonb not null,
 updated_at timestamptz not null default now(), unique(id,user_id),
 check(payload->>'id'=id::text and payload->>'userId'=user_id::text and (payload->>'version')::integer=version),
 check(payload->'rule'->>'frequency' in ('daily','weekly','monthly','custom')),
 check((payload->'rule'->>'interval')::integer between 1 and 365)
);
create table public.tasks (
 id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade,
 version integer not null check(version>0), payload jsonb not null,
 category_id uuid generated always as ((payload->>'categoryId')::uuid) stored,
 series_id uuid generated always as ((payload->>'seriesId')::uuid) stored,
 occurrence_key text generated always as (payload->>'occurrenceKey') stored,
 updated_at timestamptz not null default now(), unique(id,user_id),
 foreign key(category_id,user_id) references public.categories(id,user_id),
 foreign key(series_id,user_id) references public.recurring_series(id,user_id),
 unique(user_id,series_id,occurrence_key),
 check(payload->>'id'=id::text and payload->>'userId'=user_id::text and (payload->>'version')::integer=version),
 check(jsonb_typeof(payload->'title')='string' and char_length(payload->>'title') between 1 and 240),
 check(payload->>'priority' in ('critical','high','medium','low')),
 check(payload->>'status' in ('open','completed','cancelled')),
 check(payload->>'deadline' is not null and payload->>'timezone' is not null),
 check((payload->>'status'='completed')=(payload->>'completedAt' is not null))
);
create table public.task_events (
 id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade,
 version integer not null default 1 check(version=1), payload jsonb not null,
 task_id uuid generated always as ((payload->>'taskId')::uuid) stored,
 updated_at timestamptz not null default now(), unique(id,user_id),
 foreign key(task_id,user_id) references public.tasks(id,user_id),
 check(payload->>'id'=id::text and payload->>'userId'=user_id::text and (payload->>'version')::integer=version),
 check(payload->>'kind' in ('created','updated','completed','reopened','cancelled','overdue','rescheduled','priority_changed','category_changed','archived','unarchived','deleted','note_added','skipped'))
);
create table public.task_notes (
 id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade,
 version integer not null check(version>0), payload jsonb not null,
 task_id uuid generated always as ((payload->>'taskId')::uuid) stored,
 updated_at timestamptz not null default now(), unique(id,user_id),
 foreign key(task_id,user_id) references public.tasks(id,user_id),
 check(payload->>'id'=id::text and payload->>'userId'=user_id::text and (payload->>'version')::integer=version),
 check(char_length(payload->>'text')<=20000)
);
create table public.reminders (
 id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade,
 version integer not null check(version>0), payload jsonb not null,
 task_id uuid generated always as ((payload->>'taskId')::uuid) stored,
 updated_at timestamptz not null default now(), unique(id,user_id),
 foreign key(task_id,user_id) references public.tasks(id,user_id),
 check(payload->>'id'=id::text and payload->>'userId'=user_id::text and (payload->>'version')::integer=version)
);
create table public.user_settings (
 id uuid primary key, user_id uuid not null unique references auth.users(id) on delete cascade,
 version integer not null check(version>0), payload jsonb not null,
 updated_at timestamptz not null default now(), unique(id,user_id),
 check(id=user_id),
 check(payload->>'id'=id::text and payload->>'userId'=user_id::text and (payload->>'version')::integer=version)
);
create table public.task_occurrences (
 id uuid primary key references public.tasks(id),
 user_id uuid not null references auth.users(id) on delete cascade,
 series_id uuid not null, occurrence_key text not null,
 foreign key(id,user_id) references public.tasks(id,user_id),
 foreign key(series_id,user_id) references public.recurring_series(id,user_id),
 unique(user_id,series_id,occurrence_key)
);
create table public.devices (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 name text not null check(char_length(name)<=120), last_seen_at timestamptz not null default now()
);
create table public.sync_operations (
 id uuid not null, user_id uuid not null references auth.users(id) on delete cascade,
 entity text not null, record_id uuid not null, fingerprint text not null,
 result jsonb not null, created_at timestamptz not null default now(), primary key(user_id,id)
);
create table public.backup_records (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 checksum text not null check(length(checksum)=64), record_count integer not null check(record_count>=0),
 created_at timestamptz not null default now()
);
create table public.push_subscriptions (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 endpoint text not null unique check(endpoint like 'https://%'), subscription jsonb not null,
 created_at timestamptz not null default now(),
 check(subscription->>'endpoint'=endpoint)
);
-- Push claims are durable and retryable. The service worker de-duplicates by reminder UUID.
create table public.notification_deliveries (
 reminder_id uuid not null references public.reminders(id), subscription_id uuid not null references public.push_subscriptions(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 delivery_key text not null,
 sent_at timestamptz, attempts integer not null default 0, claimed_until timestamptz,
 primary key(reminder_id,subscription_id,delivery_key)
);

do $$ declare t text; begin
 foreach t in array array['profiles','categories','recurring_series','tasks','task_events','task_notes','reminders','user_settings','task_occurrences','devices','sync_operations','backup_records','push_subscriptions','notification_deliveries'] loop
  execute format('alter table public.%I enable row level security',t);
  if t='profiles' then execute 'create policy own_profile on public.profiles for select to authenticated using (id=(select auth.uid()))';
  else execute format('create policy own_records on public.%I for select to authenticated using (user_id=(select auth.uid()))',t);end if;
  execute format('revoke all on public.%I from anon, authenticated',t);
  execute format('grant select on public.%I to authenticated',t);
  if t not in ('profiles') then execute format('create index %I on public.%I(user_id)',t||'_owner_idx',t); end if;
 end loop;
end $$;
create policy own_push_insert on public.push_subscriptions for insert to authenticated with check(user_id=(select auth.uid()));
create policy own_push_update on public.push_subscriptions for update to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy own_push_delete on public.push_subscriptions for delete to authenticated using(user_id=(select auth.uid()));
grant insert,update,delete on public.push_subscriptions to authenticated;
create index tasks_deadline_idx on public.tasks(user_id,((payload->>'deadline')));
create index events_task_idx on public.task_events(user_id,task_id,updated_at);

create function public.apply_sync_operation(p_operation_id uuid,p_entity text,p_record_id uuid,p_base_version integer,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=auth.uid(); current_doc jsonb; current_version integer; result_doc jsonb; response jsonb; existing public.sync_operations; fingerprint text; record_owner uuid;
begin
 if uid is null then raise exception 'Authentication required' using errcode='42501';end if;
 if p_entity not in ('tasks','categories','task_events','task_notes','reminders','recurring_series','user_settings') then raise exception 'Unsupported entity';end if;
 if octet_length(p_payload::text)>131072 then raise exception 'Document too large';end if;
 if p_payload->>'userId' is distinct from uid::text or p_payload->>'id' is distinct from p_record_id::text then raise exception 'Ownership mismatch' using errcode='42501';end if;
 if p_base_version<0 then raise exception 'Invalid base version';end if;
 if p_payload->>'createdAt' is null or p_payload->>'updatedAt' is null then raise exception 'Missing timestamp';end if;
 perform (p_payload->>'createdAt')::timestamptz;
 if p_entity='tasks' then perform (p_payload->>'deadline')::timestamptz; if not exists(select 1 from pg_timezone_names where name=p_payload->>'timezone') then raise exception 'Invalid timezone';end if;end if;
 fingerprint:=md5(p_entity||p_record_id::text||p_base_version::text||p_payload::text);
 -- Serialize both idempotency keys and individual records, including concurrent creates.
 perform pg_advisory_xact_lock(hashtextextended(uid::text||p_operation_id::text,0));
 select * into existing from public.sync_operations where user_id=uid and id=p_operation_id;
 if found then if existing.fingerprint<>fingerprint then raise exception 'Operation ID reused with different content';end if;return existing.result;end if;
 perform pg_advisory_xact_lock(hashtextextended(p_entity||p_record_id::text,0));
 execute format('select user_id from public.%I where id=$1',p_entity) into record_owner using p_record_id;
 if record_owner is not null and record_owner<>uid then raise exception 'Record unavailable' using errcode='42501';end if;
 execute format('select payload,version from public.%I where id=$1 and user_id=$2 for update',p_entity) into current_doc,current_version using p_record_id,uid;
 if coalesce(current_version,0)<>p_base_version or (p_entity='task_events' and current_version is not null) then
  if current_doc is null then raise exception 'Record missing or inaccessible';end if;
  return jsonb_build_object('conflict',true,'record',current_doc);
 end if;
 result_doc:=p_payload||jsonb_build_object('version',p_base_version+1,'updatedAt',to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));
 if current_doc is not null then result_doc:=result_doc||jsonb_build_object('createdAt',current_doc->>'createdAt');end if;
 execute format('insert into public.%I(id,user_id,version,payload) values ($1,$2,$3,$4) on conflict(id) do update set version=excluded.version,payload=excluded.payload,updated_at=now() where %I.user_id=excluded.user_id',p_entity,p_entity) using p_record_id,uid,p_base_version+1,result_doc;
 if p_entity='tasks' and result_doc->>'seriesId' is not null then
  insert into public.task_occurrences(id,user_id,series_id,occurrence_key) values(p_record_id,uid,(result_doc->>'seriesId')::uuid,result_doc->>'occurrenceKey') on conflict(id) do nothing;
 end if;
 response:=jsonb_build_object('conflict',false,'record',result_doc);
 insert into public.sync_operations(id,user_id,entity,record_id,fingerprint,result) values(p_operation_id,uid,p_entity,p_record_id,fingerprint,response);
 return response;
end $$;
revoke all on function public.apply_sync_operation(uuid,text,uuid,integer,jsonb) from public,anon;
grant execute on function public.apply_sync_operation(uuid,text,uuid,integer,jsonb) to authenticated;

-- Server-only reminder claim; overlapping scheduler invocations cannot claim the same pair.
create function public.claim_due_push() returns table(reminder_id uuid,subscription_id uuid,user_id uuid,subscription jsonb,title text,kind text,delivery_key text,reminder_version integer)
language sql security definer set search_path=public,pg_temp as $$
 with due as (
  select r.id reminder_id,s.id subscription_id,r.user_id,s.subscription,t.payload->>'title' title,r.payload->>'kind' kind,
   coalesce(r.payload->>'snoozedUntil',r.payload->>'scheduledAt') delivery_key,r.version reminder_version
  from reminders r join tasks t on t.id=r.task_id and t.user_id=r.user_id
  join user_settings u on u.user_id=r.user_id join push_subscriptions s on s.user_id=r.user_id
  where (u.payload->>'notifications')::boolean and t.payload->>'status'='open' and t.payload->>'deletedAt' is null
   and not (t.payload->>'archived')::boolean and r.payload->>'dismissedAt' is null and r.payload->>'deliveredAt' is null
   and coalesce((r.payload->>'snoozedUntil')::timestamptz,(r.payload->>'scheduledAt')::timestamptz)<=now()
  order by r.updated_at limit 100
 ), claims as (
  insert into notification_deliveries(reminder_id,subscription_id,user_id,delivery_key,attempts,claimed_until)
  select reminder_id,subscription_id,user_id,delivery_key,1,now()+interval '2 minutes' from due
  on conflict(reminder_id,subscription_id,delivery_key) do update set attempts=notification_deliveries.attempts+1,claimed_until=now()+interval '2 minutes'
   where notification_deliveries.sent_at is null and notification_deliveries.claimed_until<now() and notification_deliveries.attempts<10
  returning reminder_id,subscription_id,delivery_key
 ) select due.* from due join claims using(reminder_id,subscription_id,delivery_key);
$$;
revoke all on function public.claim_due_push() from public,anon,authenticated;
grant execute on function public.claim_due_push() to service_role;

create function public.ack_push_delivery(p_reminder_id uuid,p_subscription_id uuid,p_delivery_key text,p_version integer)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare delivered text:=to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
begin
 update notification_deliveries set sent_at=now() where reminder_id=p_reminder_id and subscription_id=p_subscription_id and delivery_key=p_delivery_key;
 update reminders set version=version+1,updated_at=now(),payload=payload||jsonb_build_object('deliveredAt',delivered,'updatedAt',delivered,'version',version+1)
 where id=p_reminder_id and version=p_version and payload->>'dismissedAt' is null and payload->>'deliveredAt' is null
  and coalesce(payload->>'snoozedUntil',payload->>'scheduledAt')=p_delivery_key;
end $$;
revoke all on function public.ack_push_delivery(uuid,uuid,text,integer) from public,anon,authenticated;
grant execute on function public.ack_push_delivery(uuid,uuid,text,integer) to service_role;
grant select,delete on public.push_subscriptions to service_role;
commit;
