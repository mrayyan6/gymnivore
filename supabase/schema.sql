-- Gym Coach: the whole database in one file.
--
-- This is Postgres on Supabase (https://supabase.com). It needs the auth and storage parts of Supabase, so a plain Postgres server is not enough.
--
-- How to run it:
--   1. Make a new, empty Supabase project.
--   2. Set your time zone in app_today() below.
--   3. Open SQL Editor in the Supabase dashboard, paste this whole file and press Run.
-- Run it once, in an empty project. A second run stops with "already exists".
--
-- The rules for every personal table: only the owner gets in, only after a strong login, and rows are marked as deleted instead of removed.

-- ============================================================
-- 1. Your time zone
-- ============================================================

-- CHANGE THIS: put your own time zone in place of UTC, for example 'Europe/Berlin' or 'America/New_York'.
-- All names: select name from pg_timezone_names;
-- It decides when a new day starts for the widget and for the daily AI limits. With the wrong zone the widget shows the wrong day around midnight.
-- To change it later, run only this one statement again.
create or replace function public.app_today() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone 'UTC')::date
$$;
-- Only the functions in this file use it.
revoke all on function public.app_today() from public, anon, authenticated;

-- ============================================================
-- 2. Helpers for the tables
-- ============================================================

create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end $$;
revoke all on function public.touch_updated_at() from public, anon, authenticated;

-- A login counts as strong with a 6 digit code, or with a passkey (fingerprint, face or device PIN).
-- Supabase only lets a login with the code add a passkey, so a stolen password alone is still not enough.
create function public.strong_login() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
      or coalesce(auth.jwt() -> 'amr', '[]'::jsonb) @> '[{"method": "passkey"}]'::jsonb
$$;
revoke all on function public.strong_login() from public, anon, authenticated;
grant execute on function public.strong_login() to authenticated;

-- ============================================================
-- 3. Tables
-- ============================================================

create table public.user_settings (
  id uuid primary key default auth.uid(),
  user_id uuid not null unique default auth.uid() references auth.users(id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 40),
  height_cm numeric(5,1) check (height_cm between 100 and 250),
  birth_year int check (birth_year between 1920 and 2015),
  sex text check (sex in ('male','female')),
  goal_mode text not null default 'gain' check (goal_mode in ('gain','maintain','lose')),
  kcal_target int check (kcal_target between 1000 and 6000),
  -- When the calorie target last changed. A new change is only offered after 14 days.
  kcal_target_set_on date,
  protein_target_g int check (protein_target_g between 30 and 400),
  priority_muscles text[] not null default '{}',
  -- 1 is Monday and 7 is Sunday
  training_days int[] not null default '{1,2,4,5}',
  day_overrides jsonb not null default '{}' check (pg_column_size(day_overrides) < 20000),
  comeback_start date,
  start_weights jsonb not null default '{}' check (pg_column_size(start_weights) < 20000),
  weight_steps jsonb not null default '{}' check (pg_column_size(weight_steps) < 20000),
  videos jsonb not null default '{}' check (pg_column_size(videos) < 20000),
  theme text not null default 'system' check (theme in ('system','light','dark')),
  -- For someone who only tracks food: hides everything about the gym and leaves training out of the calorie target.
  food_only boolean not null default false,
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  check (id = user_id)
);

create table public.equipment (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  type text not null check (char_length(type) between 1 and 40),
  name text not null check (char_length(name) between 1 and 80),
  note text not null default '' check (char_length(note) <= 300),
  photo_path text check (char_length(photo_path) <= 200),
  exercise_ids text[] not null default '{}' check (cardinality(exercise_ids) <= 40),
  confirmed boolean not null default false,
  updated_at timestamptz not null default now(),
  deleted boolean not null default false
);

-- Exercises the user adds. guide holds the written steps and figure the choices for the drawing.
create table public.my_exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  muscle text not null check (muscle in ('chest','back','shoulders','biceps','triceps','forearms','abs','legs')),
  helps text[] not null default '{}' check (cardinality(helps) <= 3),
  needs text[] not null default '{}' check (cardinality(needs) <= 4),
  kind text not null default 'weight' check (kind in ('weight','bodyweight','time')),
  load text not null default 'total' check (load in ('per hand','total','added','none')),
  per_side boolean not null default false,
  step numeric(4,2) not null default 2.5 check (step between 0.25 and 20),
  guide jsonb not null default '{}' check (jsonb_typeof(guide) = 'object' and pg_column_size(guide) < 6000),
  figure jsonb check (pg_column_size(figure) < 2000),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false
);

create table public.plan_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  weekday int not null check (weekday between 1 and 7),
  position int not null check (position between 0 and 100),
  exercise_id text not null check (char_length(exercise_id) between 1 and 60),
  sets int not null check (sets between 1 and 10),
  rep_min int not null check (rep_min between 1 and 600),
  rep_max int not null check (rep_max between 1 and 600),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  check (rep_min <= rep_max)
);

create table public.focuses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  request_text text not null default '' check (char_length(request_text) <= 500),
  muscles text[] not null default '{}' check (cardinality(muscles) <= 2),
  changes jsonb not null default '[]' check (jsonb_typeof(changes) = 'array' and pg_column_size(changes) < 20000),
  summary text not null default '' check (char_length(summary) <= 2000),
  status text not null default 'active' check (status in ('active','cancelled')),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false
);

create table public.workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  local_date date not null check (local_date between date '2015-01-01' and date '2100-01-01'),
  plan_weekday int check (plan_weekday between 1 and 7),
  focus_id uuid,
  source text not null default 'app' check (source in ('app','fitnotes')),
  note text not null default '' check (char_length(note) <= 1000),
  finished_at timestamptz,
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  unique (id, user_id)
);

create table public.sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  workout_id uuid not null,
  local_date date not null,
  exercise_id text not null check (char_length(exercise_id) between 1 and 60),
  set_no int not null check (set_no between 1 and 30),
  planned_weight_kg numeric(6,2) check (planned_weight_kg between 0 and 1000),
  planned_reps int check (planned_reps between 0 and 1000),
  weight_kg numeric(6,2) check (weight_kg between 0 and 1000),
  reps int check (reps between 0 and 1000),
  rep_range text check (rep_range ~ '^[0-9]{1,3}-[0-9]{1,3}$'),
  effort int check (effort between 0 and 2),
  status text not null default 'done' check (status in ('done','changed','skipped')),
  placeholder boolean not null default false,
  done_at timestamptz,
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  foreign key (workout_id, user_id) references public.workouts (id, user_id) on delete cascade
);

-- Sports, walks and steps, so a day with more movement gets more food.
create table public.activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  local_date date not null check (local_date between date '2015-01-01' and date '2100-01-01'),
  kind text not null check (kind in ('football','run','walk','cycle','swim','other','steps')),
  minutes numeric(5,1) check (minutes between 0 and 1440),
  km numeric(6,2) check (km between 0 and 300),
  steps int check (steps between 0 and 200000),
  kcal numeric(6,1) check (kcal between 0 and 10000),
  source text not null default 'manual' check (source in ('manual','photo','health')),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false
);

create table public.foods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  portion_label text not null default '1 serving' check (char_length(portion_label) <= 60),
  grams numeric(7,1) check (grams between 0 and 5000),
  kcal numeric(7,1) not null check (kcal between 0 and 10000),
  protein_g numeric(6,1) not null default 0 check (protein_g between 0 and 1000),
  carbs_g numeric(6,1) check (carbs_g between 0 and 2000),
  fat_g numeric(6,1) check (fat_g between 0 and 1000),
  -- A packet that was scanned and saved once is found again without internet.
  barcode text check (barcode ~ '^[0-9]{8,14}$'),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false
);

create table public.food_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  local_date date not null,
  name text not null check (char_length(name) between 1 and 200),
  food_id uuid,
  quantity numeric(6,2) not null default 1 check (quantity > 0 and quantity <= 100),
  kcal numeric(7,1) check (kcal between 0 and 10000),
  kcal_low numeric(7,1) check (kcal_low between 0 and 10000),
  kcal_high numeric(7,1) check (kcal_high between 0 and 10000),
  protein_g numeric(6,1) check (protein_g between 0 and 1000),
  -- Empty means unknown
  carbs_g numeric(6,1) check (carbs_g between 0 and 2000),
  fat_g numeric(6,1) check (fat_g between 0 and 1000),
  source text not null default 'manual' check (source in ('photo','text','saved','manual')),
  photo_path text check (char_length(photo_path) <= 200),
  eaten_at timestamptz,
  updated_at timestamptz not null default now(),
  deleted boolean not null default false
);

create table public.body_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  local_date date not null,
  weight_kg numeric(5,2) check (weight_kg between 25 and 350),
  waist_cm numeric(5,1) check (waist_cm between 30 and 250),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false
);

-- What the home screen widget shows, one small summary for each day
create table public.widget_snapshots (
  id uuid primary key default auth.uid(),
  user_id uuid not null unique default auth.uid() references auth.users(id) on delete cascade,
  days jsonb not null default '{}' check (jsonb_typeof(days) = 'object' and pg_column_size(days) < 20000),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  check (id = user_id)
);

-- Only a hash of each token is kept, so nobody can read a token from here.
create table public.widget_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  label text not null default 'Phone' check (char_length(label) <= 40),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false
);

-- Written only by claim_ai_call below. Users can read their own numbers.
create table public.usage_counters (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  kind text not null check (kind in ('food','machine','coach','parse')),
  count int not null default 0,
  primary key (user_id, day, kind)
);

-- ============================================================
-- 4. Row level security, indexes and the time of the last change
-- ============================================================

do $$
declare t text;
begin
  foreach t in array array['user_settings','equipment','my_exercises','plan_items','focuses','workouts','sets',
    'activities','foods','food_entries','body_logs','widget_snapshots','widget_tokens'] loop
    execute format('create trigger touch before insert or update on public.%I for each row execute function public.touch_updated_at()', t);
    execute format('create index on public.%I (user_id, updated_at)', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
    execute format('create policy owner_read on public.%I for select to authenticated using (user_id = (select auth.uid()))', t);
    execute format('create policy owner_add on public.%I for insert to authenticated with check (user_id = (select auth.uid()))', t);
    execute format('create policy owner_edit on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('create policy strong_login on public.%I as restrictive for all to authenticated using ((select public.strong_login())) with check ((select public.strong_login()))', t);
  end loop;
end $$;

create index on public.sets (user_id, exercise_id, local_date);

-- Users can only read their own AI counter.
alter table public.usage_counters enable row level security;
revoke all on public.usage_counters from public, anon, authenticated;
grant select on public.usage_counters to authenticated;
create policy owner_read on public.usage_counters for select to authenticated using (user_id = (select auth.uid()));
create policy strong_login on public.usage_counters as restrictive for all to authenticated
  using ((select public.strong_login())) with check ((select public.strong_login()));

-- ============================================================
-- 5. Functions the site calls
-- ============================================================

-- Counts one AI call for the signed in user. Returns false when a daily limit is reached.
-- All accounts share one Gemini key and one Groq key, so there are two kinds of limits for each day:
--   60 calls for one person, so nobody can use up everything alone.
--   90 calls for everybody together, for each of: photos and food (food and machine, Gemini first), the coach, and reading typed sets (both Groq).
-- Google and Groq set their own free limits and change them. Change the two numbers if your keys allow more or less.
create function public.claim_ai_call(p_kind text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_day date := public.app_today();
  v_own int;
  v_shared int;
begin
  if v_user is null or not public.strong_login() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('claim_ai_call'));
  select coalesce(sum(count) filter (where user_id = v_user), 0),
         coalesce(sum(count) filter (where kind = p_kind or (kind in ('food', 'machine') and p_kind in ('food', 'machine'))), 0)
    into v_own, v_shared from public.usage_counters where day = v_day;
  if v_own >= 60 or v_shared >= 90 then
    return false;
  end if;
  insert into public.usage_counters (user_id, day, kind, count) values (v_user, v_day, p_kind, 1)
    on conflict (user_id, day, kind) do update set count = public.usage_counters.count + 1;
  return true;
end $$;
revoke all on function public.claim_ai_call(text) from public, anon, authenticated;
grant execute on function public.claim_ai_call(text) to authenticated;

-- The widget has no login. A long random token finds one person's snapshot and nothing else.
create function public.widget_summary(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select s.days -> to_char(public.app_today(), 'YYYY-MM-DD')
         || jsonb_build_object('updated_at', s.updated_at)
  from public.widget_tokens t
  join public.widget_snapshots s on s.user_id = t.user_id
  where char_length(p_token) between 40 and 100
    and t.token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
    and not t.deleted
$$;
revoke all on function public.widget_summary(text) from public, anon, authenticated;
grant execute on function public.widget_summary(text) to anon, authenticated;

-- The Android app sends steps and workouts from Samsung Health with the widget token. The token can add these rows and read the widget summary, and nothing else.
-- The same workout always gets the same id, so sending it again changes one row. A row the user deleted stays deleted.
create function public.save_activities(p_token text, p_rows jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_user uuid;
begin
  select t.user_id into v_user from public.widget_tokens t
    where char_length(p_token) between 40 and 100 and t.token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex') and not t.deleted;
  if v_user is null then return false; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) > 40 then raise exception 'bad rows' using errcode = '22023'; end if;
  insert into public.activities as a (id, user_id, local_date, kind, minutes, km, steps, kcal, source)
    select distinct on (r.key) md5(v_user::text || ':health:' || r.key)::uuid, v_user, r.local_date, r.kind, r.minutes, r.km, r.steps, r.kcal, 'health'
    from jsonb_to_recordset(p_rows) as r(key text, local_date date, kind text, minutes numeric, km numeric, steps int, kcal numeric)
    where char_length(r.key) between 1 and 80 and r.local_date between current_date - 40 and current_date + 1
  on conflict (id) do update set local_date = excluded.local_date, kind = excluded.kind, minutes = excluded.minutes, km = excluded.km, steps = excluded.steps, kcal = excluded.kcal
    where a.user_id = v_user and a.source = 'health'
      and (a.local_date, a.kind, a.minutes, a.km, a.steps, a.kcal) is distinct from (excluded.local_date, excluded.kind, excluded.minutes, excluded.km, excluded.steps, excluded.kcal);
  return true;
end $$;
revoke all on function public.save_activities(text, jsonb) from public, anon, authenticated;
grant execute on function public.save_activities(text, jsonb) to anon, authenticated;

-- ============================================================
-- 6. Private photo storage
-- ============================================================

-- Files live under a folder named after the owner's user id.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 1048576, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = 1048576, allowed_mime_types = array['image/jpeg'];

create policy photos_read on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.strong_login()));
create policy photos_add on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.strong_login()));
create policy photos_remove on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.strong_login()));
