-- Existing tables are RLS enabled/service-role only.
-- No existing settings change. No publication or delivery is enabled here.
alter table public.web_push_subscriptions
  add column notify_x_union boolean not null default false,
  add column notify_x_union_since timestamptz,
  add constraint web_push_union_opt_in_check
    check (notify_x_union = (notify_x_union_since is not null));

alter table public.x_recruitment_schedule_runs
  add column union_push_new_count integer,
  add column union_push_completed_at timestamptz,
  add constraint x_recruitment_union_push_final_check
    check ((union_push_new_count is null and union_push_completed_at is null)
        or (union_push_new_count is not null and union_push_new_count >= 0
            and union_push_completed_at is not null and union_push_completed_at >= executed_at));
