-- Optional sample data. First sign up using the email below, then replace it.
-- The auth trigger creates the profile automatically.

-- Promote the account intended to administer the application:
-- update public.profiles set role = 'admin' where email = 'admin@example.com';

-- Add a sample quiz for an existing host account:
with sample_host as (
  select id from public.profiles
  where email = 'host@example.com' and role = 'host' and is_active = true
  limit 1
), new_quiz as (
  insert into public.quizzes (owner_id, title)
  select id, 'Sample General Knowledge Quiz' from sample_host
  returning id
)
insert into public.questions (quiz_id, position, text, options, correct_index, time_limit_seconds)
select id, 0, 'Which planet is known as the Red Planet?',
       '["Earth", "Mars", "Jupiter", "Venus"]'::jsonb, 2, 30
from new_quiz;
