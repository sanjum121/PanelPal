create table projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users not null,
  title text not null,
  profile_json jsonb not null,
  created_at timestamptz default now()
);

create table sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users not null,
  project_id uuid references projects on delete cascade,
  mode text not null check (mode in ('fyp','viva','hr')),
  difficulty text not null default 'standard' check (difficulty in ('friendly','standard','strict')),
  persona text default 'balanced',
  language text default 'en',
  practice_mode text not null default 'text' check (practice_mode in ('text','voice','video')),
  requested_practice_mode text,
  confidence_before int check (confidence_before between 1 and 5),
  confidence_after int check (confidence_after between 1 and 5),
  summary_json jsonb,
  created_at timestamptz default now(),
  completed_at timestamptz
);

create table turns (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references sessions on delete cascade,
  idx int not null,
  stage text,
  is_followup boolean default false,
  question text not null,
  answer text,
  scores_json jsonb,
  metrics_json jsonb,
  video_metrics_json jsonb,
  created_at timestamptz default now()
);

create table usage (
  user_id uuid references auth.users,
  day date default current_date,
  sessions_started int default 0,
  llm_calls int default 0,
  primary key (user_id, day)
);

-- RLS policies
alter table projects enable row level security;
alter table sessions enable row level security;
alter table turns enable row level security;
alter table usage enable row level security;

create policy "Users can manage their own projects"
  on projects for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can manage their own sessions"
  on sessions for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can manage their own turns"
  on turns for all
  using (exists (select 1 from sessions where sessions.id = turns.session_id and sessions.user_id = auth.uid()))
  with check (exists (select 1 from sessions where sessions.id = turns.session_id and sessions.user_id = auth.uid()));

create policy "Users can manage their own usage"
  on usage for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
