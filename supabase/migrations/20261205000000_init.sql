-- Next Man Up: initial schema
-- Run with the Supabase CLI (`supabase db push`) or paste into the SQL editor.
--
-- Principles
-- * NFL data (players, games, plays, injury statuses) is written only by the
--   stats worker using the service role key. Everyone signed in can read it.
-- * League data is readable by league members. Writes go through server code
--   (route handlers / server actions) that checks the rules first.
-- * Swaps, draft picks and injury status changes are never edited or deleted:
--   they are the record we use to settle disputes.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Leagues and teams
-- ---------------------------------------------------------------------------

create table public.leagues (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  season int not null,
  commissioner_id uuid not null references auth.users (id),
  -- League settings; defaults match claude/draft-spec.md and injury-sub-rules.md
  settings jsonb not null default jsonb_build_object(
    'teams', 12,
    'benchSize', 7,                 -- 6, 7 or 8
    'irSlots', 2,
    'thirdRoundReversal', false,
    'pickSeconds', 90,
    'subTriggerStatuses', jsonb_build_array('out'),  -- later: ['doubtful','out']
    'subMinWindowMinutes', 10,
    'lineupSlots', jsonb_build_array(
      jsonb_build_object('id','QB',  'accepts', jsonb_build_array('QB')),
      jsonb_build_object('id','RB1', 'accepts', jsonb_build_array('RB')),
      jsonb_build_object('id','RB2', 'accepts', jsonb_build_array('RB')),
      jsonb_build_object('id','WR1', 'accepts', jsonb_build_array('WR')),
      jsonb_build_object('id','WR2', 'accepts', jsonb_build_array('WR')),
      jsonb_build_object('id','TE',  'accepts', jsonb_build_array('TE')),
      jsonb_build_object('id','FLEX','accepts', jsonb_build_array('RB','WR','TE')),
      jsonb_build_object('id','K',   'accepts', jsonb_build_array('K')),
      jsonb_build_object('id','DEF', 'accepts', jsonb_build_array('DEF'))
    )
  ),
  created_at timestamptz not null default now()
);

create table public.league_members (
  league_id uuid not null references public.leagues (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'manager' check (role in ('commissioner', 'manager')),
  joined_at timestamptz not null default now(),
  primary key (league_id, user_id)
);

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references public.leagues (id) on delete cascade,
  owner_id uuid references auth.users (id),
  name text not null,
  draft_position int,
  created_at timestamptz not null default now(),
  unique (league_id, name)
);

create table public.matchups (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references public.leagues (id) on delete cascade,
  week int not null,
  home_team_id uuid not null references public.teams (id),
  away_team_id uuid not null references public.teams (id)
);

-- ---------------------------------------------------------------------------
-- NFL data (written by the stats worker)
-- ---------------------------------------------------------------------------

create table public.nfl_players (
  id text primary key,               -- the data provider's player id
  full_name text not null,
  position text not null check (position in ('QB','RB','WR','TE','K','DEF')),
  nfl_team text,
  on_official_ir boolean not null default false,  -- drives IR eligibility
  updated_at timestamptz not null default now()
);

create table public.nfl_games (
  id text primary key,               -- the data provider's game id
  season int not null,
  week int not null,
  home_team text not null,
  away_team text not null,
  kickoff_at timestamptz not null,   -- each player locks at his game's kickoff
  status text not null default 'scheduled' check (status in ('scheduled','inprogress','final')),
  -- {"1": "2026-12-06T18:31:02Z", ...} filled in as each period ends (5+ = OT)
  period_ended_at jsonb not null default '{}'::jsonb,
  final_at timestamptz
);
create index on public.nfl_games (season, week);

create table public.plays (
  id text primary key,               -- the data provider's play id
  game_id text not null references public.nfl_games (id),
  wall_clock timestamptz not null,   -- when the play happened (NOT when we got it)
  period int not null,
  sequence numeric,
  description text,
  deleted boolean not null default false,  -- the feed can retract plays
  updated_at timestamptz not null default now()
);
create index on public.plays (game_id, wall_clock);

-- Stats each player earned on a play. Stat corrections update these rows,
-- and because they belong to a play, they land on whoever held the slot then.
create table public.play_stats (
  play_id text not null references public.plays (id) on delete cascade,
  player_id text not null references public.nfl_players (id),
  stats jsonb not null,              -- e.g. {"rushYds": 12, "rushTd": 1}
  primary key (play_id, player_id)
);
create index on public.play_stats (player_id);

-- Every in-game status change, in order. Never updated.
create table public.injury_status_events (
  id bigint generated always as identity primary key,
  player_id text not null references public.nfl_players (id),
  game_id text not null references public.nfl_games (id),
  status text not null check (status in ('active','probable','questionable','doubtful','out','benched','unknown')),
  reason text check (reason in ('injury','ejection','suspension','other')),
  period int not null,
  reported_at timestamptz not null default now(),
  source text not null default 'feed',
  raw jsonb
);
create index on public.injury_status_events (player_id, reported_at desc);

-- ---------------------------------------------------------------------------
-- Rosters, lineups and swaps
-- ---------------------------------------------------------------------------

create table public.roster_spots (
  team_id uuid not null references public.teams (id) on delete cascade,
  player_id text not null references public.nfl_players (id),
  spot text not null default 'active' check (spot in ('active','ir')),
  acquired_at timestamptz not null default now(),
  primary key (team_id, player_id)
);

-- Starters per week. Players not in a slot are on the bench (or IR).
create table public.lineup_slots (
  team_id uuid not null references public.teams (id) on delete cascade,
  week int not null,
  slot_id text not null,             -- matches leagues.settings.lineupSlots[].id
  player_id text references public.nfl_players (id),
  updated_at timestamptz not null default now(),
  primary key (team_id, week, slot_id)
);

-- One swap per slot per week; never edited or deleted.
create table public.swaps (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references public.leagues (id),
  team_id uuid not null references public.teams (id),
  week int not null,
  slot_id text not null,
  out_player_id text not null references public.nfl_players (id),
  in_player_id text not null references public.nfl_players (id),
  swapped_at timestamptz not null default now(),   -- scoring splits here
  status_event_id bigint not null references public.injury_status_events (id),
  created_by uuid not null references auth.users (id),
  unique (team_id, week, slot_id)
);

-- ---------------------------------------------------------------------------
-- Draft
-- ---------------------------------------------------------------------------

create table public.draft_picks (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references public.leagues (id) on delete cascade,
  overall int not null,
  round int not null,
  pick_in_round int not null,
  team_id uuid not null references public.teams (id),
  player_id text not null references public.nfl_players (id),
  auto_picked boolean not null default false,
  picked_at timestamptz not null default now(),
  voided_at timestamptz,             -- set by commissioner "undo last pick"
  voided_by uuid references auth.users (id)
);
-- Only one live pick per slot in the draft order
create unique index draft_picks_live_overall on public.draft_picks (league_id, overall) where voided_at is null;

-- ---------------------------------------------------------------------------
-- Logs that are only ever added to
-- ---------------------------------------------------------------------------

create or replace function public.forbid_changes() returns trigger language plpgsql as $$
begin
  raise exception '% rows can''t be changed or deleted', tg_table_name;
end $$;

create trigger swaps_append_only before update or delete on public.swaps
  for each row execute function public.forbid_changes();
create trigger injury_status_events_append_only before update or delete on public.injury_status_events
  for each row execute function public.forbid_changes();

-- Draft picks: the only allowed change is voiding a live pick.
create or replace function public.draft_picks_void_only() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'draft picks can''t be deleted; void them instead';
  end if;
  if old.voided_at is not null
     or new.voided_at is null
     or (to_jsonb(new) - 'voided_at' - 'voided_by') <> (to_jsonb(old) - 'voided_at' - 'voided_by') then
    raise exception 'draft picks can only be voided';
  end if;
  return new;
end $$;

create trigger draft_picks_void_only before update or delete on public.draft_picks
  for each row execute function public.draft_picks_void_only();

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

create or replace function public.is_league_member(target uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.league_members
    where league_id = target and user_id = auth.uid()
  );
$$;

alter table public.leagues enable row level security;
alter table public.league_members enable row level security;
alter table public.teams enable row level security;
alter table public.matchups enable row level security;
alter table public.nfl_players enable row level security;
alter table public.nfl_games enable row level security;
alter table public.plays enable row level security;
alter table public.play_stats enable row level security;
alter table public.injury_status_events enable row level security;
alter table public.roster_spots enable row level security;
alter table public.lineup_slots enable row level security;
alter table public.swaps enable row level security;
alter table public.draft_picks enable row level security;

-- NFL data: readable by anyone signed in
create policy "read nfl players" on public.nfl_players for select to authenticated using (true);
create policy "read nfl games" on public.nfl_games for select to authenticated using (true);
create policy "read plays" on public.plays for select to authenticated using (true);
create policy "read play stats" on public.play_stats for select to authenticated using (true);
create policy "read injury statuses" on public.injury_status_events for select to authenticated using (true);

-- League data: readable by members of that league
create policy "members read league" on public.leagues for select to authenticated
  using (public.is_league_member(id));
create policy "members read members" on public.league_members for select to authenticated
  using (public.is_league_member(league_id));
create policy "members read teams" on public.teams for select to authenticated
  using (public.is_league_member(league_id));
create policy "members read matchups" on public.matchups for select to authenticated
  using (public.is_league_member(league_id));
create policy "members read swaps" on public.swaps for select to authenticated
  using (public.is_league_member(league_id));
create policy "members read draft" on public.draft_picks for select to authenticated
  using (public.is_league_member(league_id));
create policy "members read rosters" on public.roster_spots for select to authenticated
  using (exists (select 1 from public.teams t where t.id = team_id and public.is_league_member(t.league_id)));
create policy "members read lineups" on public.lineup_slots for select to authenticated
  using (exists (select 1 from public.teams t where t.id = team_id and public.is_league_member(t.league_id)));

-- Writes: none from the browser yet. Server code uses the service role key and
-- runs checkSwap() and the draft rules before inserting.

-- ---------------------------------------------------------------------------
-- Real-time: phones subscribe to these for live scores, subs and the draft
-- ---------------------------------------------------------------------------

alter publication supabase_realtime add table public.play_stats, public.injury_status_events, public.swaps, public.draft_picks;
