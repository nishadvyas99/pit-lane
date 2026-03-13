-- ============================================================
-- Pit Lane F1 Fantasy — Supabase Database Schema
-- Run this in: Supabase Dashboard → SQL Editor
-- ============================================================

-- ─────────────────────────────────────────────
-- EXTENSIONS
-- ─────────────────────────────────────────────
create extension if not exists "uuid-ossp";

-- ─────────────────────────────────────────────
-- USERS (extends Supabase auth.users)
-- ─────────────────────────────────────────────
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  avatar_url text,
  total_points integer not null default 0,
  races_played integer not null default 0,
  perfect_races integer not null default 0,
  created_at timestamptz not null default now()
);

-- ─────────────────────────────────────────────
-- FRIEND GROUPS
-- ─────────────────────────────────────────────
create table public.groups (
  id uuid primary key default uuid_generate_v4(),
  name text not null,
  invite_code char(6) unique not null,  -- e.g. "XK9P2R"
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid references public.groups(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

-- ─────────────────────────────────────────────
-- RACES (synced from Jolpica F1 API)
-- ─────────────────────────────────────────────
create table public.races (
  id uuid primary key default uuid_generate_v4(),
  f1_round integer not null,               -- Jolpica round number
  season integer not null,
  name text not null,                      -- e.g. "Bahrain Grand Prix"
  circuit text not null,                   -- e.g. "Bahrain International Circuit"
  country text not null,
  race_start timestamptz not null,         -- used to lock predictions 1hr before
  status text not null default 'upcoming'  -- upcoming | live | completed
    check (status in ('upcoming', 'live', 'completed')),

  -- H2H matchups assigned by app for this race (3 matchups)
  h2h_matchups jsonb not null default '[]'::jsonb,
  -- format: [{ matchupId, driverA, driverB }]

  created_at timestamptz not null default now(),
  unique (season, f1_round)
);

-- ─────────────────────────────────────────────
-- RACE RESULTS (auto-filled from F1 API after race)
-- ─────────────────────────────────────────────
create table public.race_results (
  race_id uuid primary key references public.races(id),
  p1 text not null,
  p2 text not null,
  p3 text not null,
  fastest_lap text not null,
  dnf_drivers text[] not null default '{}',
  h2h_winners jsonb not null default '[]'::jsonb,
  -- format: [{ matchupId, winner }]
  fetched_at timestamptz not null default now()
);

-- ─────────────────────────────────────────────
-- PREDICTIONS (locked before race start)
-- ─────────────────────────────────────────────
create table public.predictions (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  race_id uuid not null references public.races(id) on delete cascade,

  -- Podium picks
  podium_p1 text not null,
  podium_p2 text not null,
  podium_p3 text not null,

  -- Fastest lap
  fastest_lap text not null,

  -- DNF picks (1–3 drivers, JSON array)
  dnf_picks text[] not null default '{}',

  -- H2H picks
  h2h_picks jsonb not null default '[]'::jsonb,
  -- format: [{ matchupId, pickedWinner }]

  submitted_at timestamptz not null default now(),
  is_locked boolean not null default false,

  unique (user_id, race_id)  -- one prediction per user per race
);

-- ─────────────────────────────────────────────
-- SCORES (computed after race, stored for leaderboard)
-- ─────────────────────────────────────────────
create table public.scores (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  race_id uuid not null references public.races(id) on delete cascade,
  total_points integer not null default 0,
  breakdown jsonb not null default '{}'::jsonb,  -- full ScoreBreakdown object
  is_perfect_race boolean not null default false,
  scored_at timestamptz not null default now(),
  unique (user_id, race_id)
);

-- ─────────────────────────────────────────────
-- INDEXES
-- ─────────────────────────────────────────────
create index on public.predictions (race_id);
create index on public.predictions (user_id);
create index on public.scores (user_id);
create index on public.scores (race_id);
create index on public.group_members (user_id);

-- ─────────────────────────────────────────────
-- ROW LEVEL SECURITY (RLS)
-- ─────────────────────────────────────────────

alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.races enable row level security;
alter table public.race_results enable row level security;
alter table public.predictions enable row level security;
alter table public.scores enable row level security;

-- Profiles: anyone can read, only you can update yours
create policy "profiles_read_all" on public.profiles for select using (true);
create policy "profiles_update_own" on public.profiles for update using (auth.uid() = id);

-- Groups: members can read their groups
create policy "groups_read_member" on public.groups for select
  using (id in (select group_id from public.group_members where user_id = auth.uid()));
create policy "groups_insert_authed" on public.groups for insert
  with check (auth.uid() = created_by);

-- Group members: visible to members of the same group
create policy "group_members_read" on public.group_members for select
  using (group_id in (select group_id from public.group_members where user_id = auth.uid()));
create policy "group_members_insert_own" on public.group_members for insert
  with check (auth.uid() = user_id);

-- Races: public read
create policy "races_read_all" on public.races for select using (true);

-- Race results: public read
create policy "race_results_read_all" on public.race_results for select using (true);

-- Predictions: you can only see your own UNTIL race is complete, then all visible
create policy "predictions_read_own" on public.predictions for select
  using (
    user_id = auth.uid()
    or race_id in (select id from public.races where status = 'completed')
  );
create policy "predictions_insert_own" on public.predictions for insert
  with check (auth.uid() = user_id);
create policy "predictions_update_own_unlocked" on public.predictions for update
  using (auth.uid() = user_id and is_locked = false);

-- Scores: public read (leaderboard needs this)
create policy "scores_read_all" on public.scores for select using (true);

-- ─────────────────────────────────────────────
-- FUNCTION: Auto-lock predictions 1hr before race
-- Called by a Supabase cron job every 5 minutes
-- ─────────────────────────────────────────────
create or replace function lock_predictions_for_upcoming_races()
returns void language plpgsql as $
begin
  update public.predictions
  set is_locked = true
  where race_id in (
    select id from public.races
    where race_start <= now() + interval '1 hour'
    and status = 'upcoming'
  )
  and is_locked = false;
end;
$;

-- ─────────────────────────────────────────────
-- FUNCTION: Update profile totals after scoring
-- ─────────────────────────────────────────────
create or replace function update_profile_totals(p_user_id uuid)
returns void language plpgsql as $
begin
  update public.profiles
  set
    total_points = (select coalesce(sum(total_points), 0) from public.scores where user_id = p_user_id),
    races_played = (select count(*) from public.scores where user_id = p_user_id),
    perfect_races = (select count(*) from public.scores where user_id = p_user_id and is_perfect_race = true)
  where id = p_user_id;
end;
$;
