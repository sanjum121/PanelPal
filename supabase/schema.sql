-- =====================================================================
-- AI Examiner (FYP Practicer) -- database schema
--
-- Safe to run on a FRESH project and to RE-RUN on an existing one:
-- every statement is idempotent (create ... if not exists, add column if not
-- exists, drop policy if exists). Paste the whole file into the Supabase
-- SQL editor and press Run.
-- =====================================================================

-- ---------- projects ------------------------------------------------
create table if not exists projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade not null,
  title text not null,
  profile_json jsonb not null,          -- structured project profile (raw PDF is never stored)
  created_at timestamptz default now()
);
alter table projects add column if not exists updated_at timestamptz default now();

-- ---------- sessions ------------------------------------------------
create table if not exists sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade not null,
  project_id uuid references projects on delete cascade,
  mode text not null check (mode in ('fyp','viva','hr')),
  difficulty text not null default 'standard' check (difficulty in ('friendly','standard','strict')),
  persona text default 'balanced',      -- balanced | technical | skeptical | supportive
  language text default 'en',           -- en | ur-en
  practice_mode text not null default 'text' check (practice_mode in ('text','voice','video')),  -- mode actually used
  requested_practice_mode text check (requested_practice_mode in ('text','voice','video')),     -- what the student picked
  confidence_before int check (confidence_before between 1 and 5),
  confidence_after int check (confidence_after between 1 and 5),
  summary_json jsonb,
  created_at timestamptz default now(),
  completed_at timestamptz
);
-- additions
alter table sessions add column if not exists context_text text;      -- viva: course topic / hr: job description
alter table sessions add column if not exists share_token text;       -- public, scores-only link (null = not shared)
create unique index if not exists sessions_share_token_key on sessions (share_token) where share_token is not null;
create index if not exists sessions_user_created_idx on sessions (user_id, created_at desc);

-- ---------- turns ---------------------------------------------------
create table if not exists turns (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references sessions on delete cascade not null,
  idx int not null,
  stage text,                           -- intro | motivation | method | ...
  is_followup boolean default false,
  question text not null,
  answer text,
  scores_json jsonb,                    -- clarity, structure, relevance, comment, better_outline, needs_followup
  metrics_json jsonb,                   -- word_count, filler_count, wpm, pause_count, duration_s ...
  video_metrics_json jsonb,             -- eye_contact_pct, head_steadiness, face_in_frame_pct
  created_at timestamptz default now()
);
-- additions
alter table turns add column if not exists retry_of uuid references turns(id) on delete cascade;  -- "Retry this question"
create unique index if not exists turns_session_idx_key on turns (session_id, idx);

-- ---------- chat (post-feedback chat, capped server-side) ------------
create table if not exists chat_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references sessions on delete cascade not null,
  user_id uuid references auth.users on delete cascade not null,
  role text not null check (role in ('user','assistant')),
  content text not null,
  created_at timestamptz default now()
);
create index if not exists chat_messages_session_idx on chat_messages (session_id, created_at);

-- ---------- in-app "was this useful?" feedback ------------------------
create table if not exists feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade not null,
  session_id uuid references sessions on delete cascade,
  useful boolean not null,
  comment text,
  created_at timestamptz default now(),
  unique (user_id, session_id)
);

-- ---------- usage (rate limiting) -----------------------------------
create table if not exists usage (
  user_id uuid references auth.users on delete cascade,
  day date default current_date,
  sessions_started int default 0,
  llm_calls int default 0,
  primary key (user_id, day)
);

-- ---------- Row Level Security --------------------------------------
alter table projects      enable row level security;
alter table sessions      enable row level security;
alter table turns         enable row level security;
alter table chat_messages enable row level security;
alter table feedback      enable row level security;
alter table usage         enable row level security;

-- Remove the old broad policies if they exist (re-run safe)
drop policy if exists "Users can manage their own projects" on projects;
drop policy if exists "Users can manage their own sessions" on sessions;
drop policy if exists "Users can manage their own turns" on turns;
drop policy if exists "Users can manage their own usage" on usage;
drop policy if exists "projects_owner_all" on projects;
drop policy if exists "sessions_owner_all" on sessions;
drop policy if exists "turns_owner_all" on turns;
drop policy if exists "chat_owner_all" on chat_messages;
drop policy if exists "feedback_owner_all" on feedback;
drop policy if exists "usage_owner_read" on usage;

create policy "projects_owner_all" on projects for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "sessions_owner_all" on sessions for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- turns: ownership is checked through the parent session
create policy "turns_owner_all" on turns for all
  using (exists (select 1 from sessions s where s.id = turns.session_id and s.user_id = auth.uid()))
  with check (exists (select 1 from sessions s where s.id = turns.session_id and s.user_id = auth.uid()));

create policy "chat_owner_all" on chat_messages for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "feedback_owner_all" on feedback for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- usage: users may only READ their own counters. Writes happen server-side with
-- the service-role key, so a student cannot reset their own daily limit.
create policy "usage_owner_read" on usage for select
  using (auth.uid() = user_id);
