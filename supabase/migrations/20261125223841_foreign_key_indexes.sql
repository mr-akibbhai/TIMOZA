-- Non-unique indexes for the live advisor's eight uncovered foreign keys.
-- No rows, UUIDs, grants or policies are changed.
begin;
create index notification_deliveries_subscription_idx on public.notification_deliveries(subscription_id);
create index reminders_task_owner_idx on public.reminders(task_id,user_id);
create index task_events_task_owner_idx on public.task_events(task_id,user_id);
create index task_notes_task_owner_idx on public.task_notes(task_id,user_id);
create index task_occurrences_id_owner_idx on public.task_occurrences(id,user_id);
create index task_occurrences_series_owner_idx on public.task_occurrences(series_id,user_id);
create index tasks_category_owner_idx on public.tasks(category_id,user_id);
create index tasks_series_owner_idx on public.tasks(series_id,user_id);
commit;
