-- QuizLive database setup. Run this in Supabase SQL Editor.
-- Auth users are created by Supabase Auth. The trigger creates their host profile.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  email text,
  role text not null default 'host' check (role in ('host','admin','player')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('host','admin','player'));

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, email, role, is_active)
  values (new.id, new.raw_user_meta_data ->> 'full_name', new.email, case when coalesce(new.is_anonymous, false) then 'player' else 'host' end, true)
  on conflict (id) do update set
    full_name = excluded.full_name,
    email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Backfill profiles for Auth accounts that existed before this trigger was added.
insert into public.profiles (id, full_name, email, role, is_active)
select id, raw_user_meta_data ->> 'full_name', email, 'host', true
from auth.users
on conflict (id) do nothing;

create table if not exists public.quizzes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  position integer not null,
  text text not null,
  options jsonb not null,
  correct_index integer not null check (correct_index between 1 and 4),
  time_limit_seconds integer not null default 30,
  unique (quiz_id, position)
);

create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  host_id uuid not null references public.profiles(id) on delete cascade,
  join_code text not null unique,
  status text not null default 'lobby' check (status in ('lobby','question','reveal','ended')),
  current_question integer not null default 0,
  question_started_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  user_id uuid,
  nickname text not null,
  score integer not null default 0,
  joined_at timestamptz not null default now()
);

create index if not exists quizzes_owner_id_idx on public.quizzes(owner_id);
create index if not exists sessions_host_id_status_idx on public.sessions(host_id, status);
create index if not exists players_session_id_score_idx on public.players(session_id, score desc);

alter table public.profiles enable row level security;
alter table public.quizzes enable row level security;
alter table public.questions enable row level security;
alter table public.sessions enable row level security;
alter table public.players enable row level security;

-- SECURITY DEFINER helper avoids recursive profile-table RLS checks.
create or replace function public.is_active_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin' and is_active);
$$;

create or replace function public.is_active_host()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'host' and is_active);
$$;

-- Profile: users can read their own profile; admins can manage all profiles.
drop policy if exists "profile self read" on public.profiles;
create policy "profile self read" on public.profiles for select to authenticated using (id = (select auth.uid()));
drop policy if exists "admin read all profiles" on public.profiles;
create policy "admin read all profiles" on public.profiles for select to authenticated using (public.is_active_admin());
drop policy if exists "admin update profiles" on public.profiles;
create policy "admin update profiles" on public.profiles for update to authenticated using (public.is_active_admin()) with check (public.is_active_admin());

-- Hosts can only access their own quizzes and questions. Admins can view/delete any quiz.
drop policy if exists "owner or admin read quizzes" on public.quizzes;
create policy "owner or admin read quizzes" on public.quizzes for select to authenticated using (owner_id = (select auth.uid()) or public.is_active_admin());
drop policy if exists "hosts create own quizzes" on public.quizzes;
create policy "hosts create own quizzes" on public.quizzes for insert to authenticated with check (owner_id = (select auth.uid()) and public.is_active_host());
drop policy if exists "owners update own quizzes" on public.quizzes;
create policy "owners update own quizzes" on public.quizzes for update to authenticated using (owner_id = (select auth.uid()) and public.is_active_host()) with check (owner_id = (select auth.uid()) and public.is_active_host());
drop policy if exists "owners or admins delete quizzes" on public.quizzes;
create policy "owners or admins delete quizzes" on public.quizzes for delete to authenticated using (owner_id = (select auth.uid()) or public.is_active_admin());

-- Question access follows quiz ownership/admin access.
drop policy if exists "read questions for accessible quizzes" on public.questions;
create policy "read questions for accessible quizzes" on public.questions for select to authenticated using (exists (select 1 from public.quizzes q where q.id = quiz_id and (q.owner_id = (select auth.uid()) or public.is_active_admin())));
drop policy if exists "manage questions for owned quizzes" on public.questions;
create policy "manage questions for owned quizzes" on public.questions for all to authenticated using (exists (select 1 from public.quizzes q where q.id = quiz_id and q.owner_id = (select auth.uid()))) with check (exists (select 1 from public.quizzes q where q.id = quiz_id and q.owner_id = (select auth.uid())));

-- Hosts can view their own sessions; admin can view all sessions. Session gameplay
-- endpoints may need additional player-facing policies depending on the shared implementation.
drop policy if exists "host or admin read sessions" on public.sessions;
create policy "host or admin read sessions" on public.sessions for select to authenticated using (host_id = (select auth.uid()) or public.is_active_admin());
drop policy if exists "hosts manage own sessions" on public.sessions;
create policy "hosts manage own sessions" on public.sessions for all to authenticated using (host_id = (select auth.uid()) and public.is_active_host()) with check (host_id = (select auth.uid()) and public.is_active_host());

-- Hosts can view players in their own sessions; gameplay/player policies may be extended.
drop policy if exists "hosts read players in own sessions" on public.players;
create policy "hosts read players in own sessions" on public.players for select to authenticated using (exists (select 1 from public.sessions s where s.id = session_id and s.host_id = (select auth.uid())));

-- Create the sample admin by updating the profile after signing up the chosen account:
-- update public.profiles set role = 'admin' where email = 'admin@example.com';
-- Anonymous sign-in is enabled in Supabase Dashboard > Authentication > Sign In / Providers > Anonymous.

-- Players: one nickname per game, and one join per user per game
alter table public.players drop constraint if exists players_session_nickname_key;
alter table public.players add constraint players_session_nickname_key unique (session_id, nickname);
alter table public.players drop constraint if exists players_session_user_key;
alter table public.players add constraint players_session_user_key unique (session_id, user_id);

-- Table privileges: RLS limits rows, but these let logged-in users reach the tables at all
grant usage on schema public to authenticated, service_role;

grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.quizzes, public.questions, public.sessions to authenticated;
grant select on public.players to authenticated;
grant all on all tables in schema public to service_role;

grant execute on function public.is_active_admin() to authenticated;
grant execute on function public.is_active_host() to authenticated;