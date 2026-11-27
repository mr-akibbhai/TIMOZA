-- Repeatable, rollback-only acceptance check. Creates no persistent accounts/data.
-- Uses random fixture IDs; existing users and records are never updated/deleted.
begin;
do $$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); unverified uuid:=gen_random_uuid();
 category_id uuid:=gen_random_uuid(); task_id uuid:=gen_random_uuid(); event_id uuid:=gen_random_uuid();
 operation_id uuid:=gen_random_uuid(); stamp text:=to_char(now() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
 doc jsonb; result jsonb; blocked boolean;
begin
 insert into auth.users(id,email_confirmed_at) values(a,now()),(b,now()),(unverified,null);
 perform set_config('request.jwt.claim.sub',a::text,true);
 set local role authenticated;
 if (select count(*) from public.profiles where id=a)<>1 then raise exception 'Owner profile missing'; end if;
 doc:=jsonb_build_object('id',category_id,'userId',a,'version',1,'createdAt',stamp,'updatedAt',stamp,'name','TIMOZA isolated test','color','#a5edcf');
 perform public.apply_sync_operation(gen_random_uuid(),'categories',category_id,0,doc);
 doc:=jsonb_build_object('id',task_id,'userId',a,'version',1,'createdAt',stamp,'updatedAt',stamp,
  'title','TIMOZA rollback-only acceptance','description','','categoryId',category_id,'priority','medium',
  'deadline','2027-01-01T00:00:00Z','timezone','Asia/Dhaka','labels','[]'::jsonb,'reminderMinutes','[]'::jsonb,
  'status','open','completedAt',null,'archived',false,'deletedAt',null,'seriesId',null,'occurrenceKey',null,'overdueRecordedFor',null);
 result:=public.apply_sync_operation(operation_id,'tasks',task_id,0,doc);
 if (result->>'conflict')::boolean then raise exception 'Initial write unexpectedly conflicted'; end if;
 if public.apply_sync_operation(operation_id,'tasks',task_id,0,doc) is distinct from result then raise exception 'Receipt replay changed'; end if;
 if (select version from public.tasks where id=task_id)<>1 then raise exception 'Replay bumped version'; end if;
 if not (public.apply_sync_operation(gen_random_uuid(),'tasks',task_id,0,doc)->>'conflict')::boolean then raise exception 'Stale write was not conflicted'; end if;
 blocked:=false;
 begin update public.tasks set version=99 where id=task_id; exception when insufficient_privilege then blocked:=true; end;
 if not blocked then raise exception 'Direct task write allowed'; end if;
 blocked:=false;
 begin perform public.apply_sync_operation(gen_random_uuid(),'tasks',task_id,1,doc-'title');
 exception when raise_exception then if sqlerrm not like '%Invalid tasks document%' then raise; end if; blocked:=true; end;
 if not blocked then raise exception 'Malformed payload allowed'; end if;
 result:=public.apply_sync_operation(gen_random_uuid(),'task_events',event_id,0,
  jsonb_build_object('id',event_id,'userId',a,'version',1,'createdAt',stamp,'updatedAt',stamp,'taskId',task_id,'kind','created','title','Test','detail','Original history'));
 result:=public.apply_sync_operation(gen_random_uuid(),'task_events',event_id,1,(result->'record')||'{"detail":"Rewrite history"}'::jsonb);
 if not (result->>'conflict')::boolean or result->'record'->>'detail'<>'Original history' then raise exception 'History changed'; end if;

 perform set_config('request.jwt.claim.sub',b::text,true);
 if exists(select 1 from public.tasks where id=task_id) then raise exception 'Cross-account read allowed'; end if;
 blocked:=false;
 begin perform public.apply_sync_operation(gen_random_uuid(),'tasks',task_id,1,doc); exception when insufficient_privilege then blocked:=true; end;
 if not blocked then raise exception 'Spoofed ownership allowed'; end if;
 blocked:=false;
 begin
  perform public.apply_sync_operation(gen_random_uuid(),'tasks',task_id,0,doc||jsonb_build_object('userId',b));
 exception when insufficient_privilege then blocked:=true; end;
 if not blocked then raise exception 'Cross-account UUID collision allowed'; end if;
 doc:=doc||jsonb_build_object('id',gen_random_uuid(),'userId',b);
 blocked:=false;
 begin perform public.apply_sync_operation(gen_random_uuid(),'tasks',(doc->>'id')::uuid,0,doc); exception when foreign_key_violation then blocked:=true; end;
 if not blocked then raise exception 'Cross-account parent allowed'; end if;

 perform set_config('request.jwt.claim.sub',unverified::text,true);
 if exists(select 1 from public.profiles where id=unverified) then raise exception 'Unverified read allowed'; end if;
 blocked:=false;
 begin perform public.apply_sync_operation(gen_random_uuid(),'tasks',(doc->>'id')::uuid,0,doc); exception when insufficient_privilege then blocked:=true; end;
 if not blocked then raise exception 'Unverified sync allowed'; end if;

 reset role;
 set local role anon;
 blocked:=false;
 begin perform 1 from public.tasks limit 1; exception when insufficient_privilege then blocked:=true; end;
 if not blocked then raise exception 'Anonymous read allowed'; end if;
 reset role;
end $$;
rollback;
select 'passed' as rollback_only_live_security_check;
