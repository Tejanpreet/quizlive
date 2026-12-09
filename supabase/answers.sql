-- QuizLive: answers table + safe answer submission (WP9).
-- Run in Supabase SQL Editor AFTER schema.sql. Safe to run more than once.
--
-- Players never touch this table directly. Only the Next.js server (service
-- role key) writes to it, through submit_answer() below.

create table if not exists public.answers (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  selected_option integer not null check (selected_option between 0 and 3), -- 0-based: position in questions.options
  is_correct boolean not null,
  response_time_ms integer not null check (response_time_ms >= 0),
  points integer not null default 0,
  answered_at timestamptz not null default now(),
  unique (player_id, question_id) -- one answer per player per question
);

create index if not exists answers_session_question_idx on public.answers(session_id, question_id);

alter table public.answers enable row level security;

-- Hosts can read answers from their own sessions; admins can read all (results pages).
drop policy if exists "host or admin read answers" on public.answers;
create policy "host or admin read answers" on public.answers for select to authenticated
using (
  public.is_active_admin()
  or exists (select 1 from public.sessions s where s.id = session_id and s.host_id = (select auth.uid()))
);

-- Saves one answer and adds its points to the player's score, as ONE step.
-- Returns 'saved', 'duplicate' (this player already answered) or 'closed'
-- (that question is no longer the open one).
create or replace function public.submit_answer(
  p_session_id uuid,
  p_player_id uuid,
  p_question_id uuid,
  p_question_index integer,
  p_selected_option integer,
  p_is_correct boolean,
  p_response_time_ms integer,
  p_points integer
) returns text
language plpgsql
set search_path = public
as $$
declare
  v_status text;
  v_current integer;
  v_inserted uuid;
begin
  -- FOR SHARE: while we hold this lock, the host's "close question" update has
  -- to wait for us. An answer can never slip in after the leaderboard is built.
  select status, current_question into v_status, v_current
  from public.sessions where id = p_session_id for share;

  if v_status is distinct from 'question' or v_current is distinct from p_question_index then
    return 'closed';
  end if;

  insert into public.answers (session_id, player_id, question_id, selected_option, is_correct, response_time_ms, points)
  values (p_session_id, p_player_id, p_question_id, p_selected_option, p_is_correct, p_response_time_ms, p_points)
  on conflict (player_id, question_id) do nothing
  returning id into v_inserted;

  if v_inserted is null then
    return 'duplicate';
  end if;

  -- score = score + x is done inside the database, so 20 simultaneous answers
  -- cannot overwrite each other the way read, add, write-back would.
  update public.players set score = score + p_points where id = p_player_id;

  return 'saved';
end;
$$;

-- Supabase lets any signed-in user call public functions. Without this, a
-- player could call submit_answer themselves and award themselves points.
revoke execute on function public.submit_answer(uuid, uuid, uuid, integer, integer, boolean, integer, integer) from public, anon, authenticated;
grant execute on function public.submit_answer(uuid, uuid, uuid, integer, integer, boolean, integer, integer) to service_role;

-- The Next.js server reads and writes answers with the service-role key, so that role needs
-- table access. (Players still cannot touch this table: RLS stays on and they get no grants.)
grant select, insert, update, delete on table public.answers to service_role;

grant select on table public.answers to authenticated;