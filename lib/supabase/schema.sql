-- QuizLive database schema matching the uploaded project's current TypeScript types
-- Run once in Supabase SQL Editor. Review existing tables first; do not run over a conflicting schema.

create extension if not exists pgcrypto;

do $$ begin
  create type public.user_role as enum ('host', 'admin', 'player');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.session_status as enum ('lobby', 'question', 'reveal', 'ended');
exception when duplicate_object then null; end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role public.user_role not null default 'host',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.quizzes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  position integer not null check (position >= 0),
  text text not null,
  options jsonb not null,
  correct_index integer not null check (correct_index between 0 and 3),
  time_limit_seconds integer not null default 20 check (time_limit_seconds > 0),
  unique (quiz_id, position),
  check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) = 4)
);

create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  host_id uuid not null references public.profiles(id) on delete cascade,
  join_code text not null unique,
  status public.session_status not null default 'lobby',
  current_question integer not null default 0 check (current_question >= 0),
  question_started_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.session_players (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  nickname text not null,
  score integer not null default 0,
  joined_at timestamptz not null default now(),
  unique (session_id, user_id)
);

create table if not exists public.answers (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  player_id uuid not null references public.session_players(id) on delete cascade,
  selected_index integer not null check (selected_index between 0 and 3),
  is_correct boolean not null default false,
  points_earned integer not null default 0,
  answered_at timestamptz not null default now(),
  unique (question_id, player_id)
);

create index if not exists quizzes_owner_id_idx on public.quizzes(owner_id);
create index if not exists questions_quiz_id_position_idx on public.questions(quiz_id, position);
create index if not exists sessions_host_id_idx on public.sessions(host_id);
create index if not exists session_players_session_id_idx on public.session_players(session_id);
create index if not exists answers_session_id_idx on public.answers(session_id);

-- Automatically create a profile for each new Supabase Auth user.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    case when coalesce(new.is_anonymous, false) then 'player'::public.user_role else 'host'::public.user_role end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Helper avoids recursive profiles RLS when checking admin status.
create or replace function public.is_active_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin' and p.is_active = true
  );
$$;

alter table public.profiles enable row level security;
alter table public.quizzes enable row level security;
alter table public.questions enable row level security;
alter table public.sessions enable row level security;
alter table public.session_players enable row level security;
alter table public.answers enable row level security;

-- Profiles: users can read their own profile; admins can read/manage all profiles.
drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin" on public.profiles
for select to authenticated
using (id = (select auth.uid()) or public.is_active_admin());

drop policy if exists "profiles_update_own_limited" on public.profiles;
create policy "profiles_update_own_limited" on public.profiles
for update to authenticated
using (id = (select auth.uid()) or public.is_active_admin())
with check (id = (select auth.uid()) or public.is_active_admin());

-- Quiz owners can manage only their own quizzes; admins can manage all.
drop policy if exists "quizzes_select_owner_or_admin" on public.quizzes;
create policy "quizzes_select_owner_or_admin" on public.quizzes
for select to authenticated
using (owner_id = (select auth.uid()) or public.is_active_admin());

drop policy if exists "quizzes_insert_owner" on public.quizzes;
create policy "quizzes_insert_owner" on public.quizzes
for insert to authenticated
with check (owner_id = (select auth.uid()) and exists (
  select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_active = true and p.role in ('host','admin')
));

drop policy if exists "quizzes_update_owner_or_admin" on public.quizzes;
create policy "quizzes_update_owner_or_admin" on public.quizzes
for update to authenticated
using (owner_id = (select auth.uid()) or public.is_active_admin())
with check (owner_id = (select auth.uid()) or public.is_active_admin());

drop policy if exists "quizzes_delete_owner_or_admin" on public.quizzes;
create policy "quizzes_delete_owner_or_admin" on public.quizzes
for delete to authenticated
using (owner_id = (select auth.uid()) or public.is_active_admin());

-- Question access follows ownership of the parent quiz.
drop policy if exists "questions_select_owner_or_admin" on public.questions;
create policy "questions_select_owner_or_admin" on public.questions
for select to authenticated
using (exists (select 1 from public.quizzes q where q.id = quiz_id and (q.owner_id = (select auth.uid()) or public.is_active_admin())));

drop policy if exists "questions_insert_owner" on public.questions;
create policy "questions_insert_owner" on public.questions
for insert to authenticated
with check (exists (select 1 from public.quizzes q where q.id = quiz_id and (q.owner_id = (select auth.uid()) or public.is_active_admin())));

drop policy if exists "questions_update_owner" on public.questions;
create policy "questions_update_owner" on public.questions
for update to authenticated
using (exists (select 1 from public.quizzes q where q.id = quiz_id and (q.owner_id = (select auth.uid()) or public.is_active_admin())))
with check (exists (select 1 from public.quizzes q where q.id = quiz_id and (q.owner_id = (select auth.uid()) or public.is_active_admin())));

drop policy if exists "questions_delete_owner" on public.questions;
create policy "questions_delete_owner" on public.questions
for delete to authenticated
using (exists (select 1 from public.quizzes q where q.id = quiz_id and (q.owner_id = (select auth.uid()) or public.is_active_admin())));

-- Session and player policies are intentionally limited to the owning host/admin for now.
-- Add player-facing policies only when the team's gameplay API contract is finalized.
drop policy if exists "sessions_select_host_or_admin" on public.sessions;
create policy "sessions_select_host_or_admin" on public.sessions
for select to authenticated
using (host_id = (select auth.uid()) or public.is_active_admin());

drop policy if exists "sessions_insert_host" on public.sessions;
create policy "sessions_insert_host" on public.sessions
for insert to authenticated
with check (host_id = (select auth.uid()) and exists (
  select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_active = true and p.role in ('host','admin')
));

drop policy if exists "sessions_update_host_or_admin" on public.sessions;
create policy "sessions_update_host_or_admin" on public.sessions
for update to authenticated
using (host_id = (select auth.uid()) or public.is_active_admin())
with check (host_id = (select auth.uid()) or public.is_active_admin());

drop policy if exists "sessions_delete_host_or_admin" on public.sessions;
create policy "sessions_delete_host_or_admin" on public.sessions
for delete to authenticated
using (host_id = (select auth.uid()) or public.is_active_admin());

drop policy if exists "session_players_select_host_or_admin" on public.session_players;
create policy "session_players_select_host_or_admin" on public.session_players
for select to authenticated
using (exists (select 1 from public.sessions s where s.id = session_id and (s.host_id = (select auth.uid()) or public.is_active_admin())));

drop policy if exists "answers_select_host_or_admin" on public.answers;
create policy "answers_select_host_or_admin" on public.answers
for select to authenticated
using (exists (select 1 from public.sessions s where s.id = session_id and (s.host_id = (select auth.uid()) or public.is_active_admin())));

-- Grants for the Supabase client roles.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.quizzes, public.questions, public.sessions, public.session_players, public.answers to authenticated;
grant select, update on public.profiles to authenticated;

