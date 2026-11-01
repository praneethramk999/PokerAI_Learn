create table if not exists public.hand_history (
  user_id uuid not null references auth.users (id) on delete cascade,
  hand_id text not null,
  record jsonb not null,
  completed_at bigint not null,
  created_at timestamptz not null default now(),
  primary key (user_id, hand_id)
);

create index if not exists hand_history_user_completed_idx
  on public.hand_history (user_id, completed_at desc);

alter table public.hand_history enable row level security;
revoke all on public.hand_history from anon, public;
grant select, insert, update, delete on public.hand_history to authenticated;

drop policy if exists "Users can read their own hand history" on public.hand_history;
create policy "Users can read their own hand history"
  on public.hand_history for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own hand history" on public.hand_history;
create policy "Users can insert their own hand history"
  on public.hand_history for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own hand history" on public.hand_history;
create policy "Users can update their own hand history"
  on public.hand_history for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own hand history" on public.hand_history;
create policy "Users can delete their own hand history"
  on public.hand_history for delete
  to authenticated
  using ((select auth.uid()) = user_id);

create table if not exists public.training_progress (
  user_id uuid primary key references auth.users (id) on delete cascade,
  progress jsonb not null,
  client_updated_at bigint not null default 0,
  created_at timestamptz not null default now()
);

alter table public.training_progress enable row level security;
revoke all on public.training_progress from anon, public;
grant select, insert, update, delete on public.training_progress to authenticated;

drop policy if exists "Users can read their own training progress" on public.training_progress;
create policy "Users can read their own training progress"
  on public.training_progress for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own training progress" on public.training_progress;
create policy "Users can insert their own training progress"
  on public.training_progress for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own training progress" on public.training_progress;
create policy "Users can update their own training progress"
  on public.training_progress for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own training progress" on public.training_progress;
create policy "Users can delete their own training progress"
  on public.training_progress for delete
  to authenticated
  using ((select auth.uid()) = user_id);
