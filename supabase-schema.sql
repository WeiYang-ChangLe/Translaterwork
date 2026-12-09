-- WordChoice — Supabase schema
-- Run this once in Supabase → SQL Editor.
-- Creates one progress row per account, with row-level security so a learner can
-- only read or change their own row.

create table if not exists public.user_progress (
  user_id            uuid primary key references auth.users (id) on delete cascade,
  total_xp           integer      not null default 0,
  completed_task_ids text[]       not null default '{}',
  streak             integer      not null default 0,
  last_practice      date,
  updated_at         timestamptz  not null default now()
);

alter table public.user_progress enable row level security;

drop policy if exists "read own progress"   on public.user_progress;
drop policy if exists "insert own progress" on public.user_progress;
drop policy if exists "update own progress" on public.user_progress;

create policy "read own progress" on public.user_progress
  for select using (auth.uid() = user_id);

create policy "insert own progress" on public.user_progress
  for insert with check (auth.uid() = user_id);

create policy "update own progress" on public.user_progress
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);


-- Explicit privileges: the page talks to the table through the Data API, so the
-- signed-in role needs table rights. RLS still decides which rows it may touch.
grant usage on schema public to anon, authenticated;
grant select, insert, update on public.user_progress to authenticated;
revoke all on public.user_progress from anon;

-- A row the moment an account is created, so the page never has to guess.
create or replace function public.create_progress_row()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.user_progress (user_id) values (new.id)
  on conflict (user_id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.create_progress_row();

-- Atomic "add points and record what was done", with the streak worked out in SQL.
-- The browser cannot do this safely on its own: two tabs would overwrite each other.
create or replace function public.add_xp(amount integer, task_id text default null)
returns public.user_progress
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  row public.user_progress;
  gained integer := greatest(coalesce(amount, 0), 0);
  tasks text[] := case when task_id is null then '{}'::text[] else array[task_id] end;
begin
  if uid is null then
    raise exception 'not signed in';
  end if;

  insert into public.user_progress as p (user_id, total_xp, completed_task_ids, streak, last_practice)
  values (uid, gained, tasks, 1, current_date)
  on conflict (user_id) do update set
    total_xp = p.total_xp + gained,
    completed_task_ids = coalesce(
      (select array_agg(distinct t) from unnest(p.completed_task_ids || tasks) as t),
      '{}'
    ),
    streak = case
      when p.last_practice = current_date then p.streak
      when p.last_practice = current_date - 1 then p.streak + 1
      else 1
    end,
    last_practice = current_date,
    updated_at = now()
  returning * into row;

  return row;
end $$;

revoke all on function public.add_xp(integer, text) from public;
grant execute on function public.add_xp(integer, text) to authenticated;
