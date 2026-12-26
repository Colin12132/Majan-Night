create table if not exists app_settings (
  key text primary key,
  value text not null
);

create table if not exists friends (
  id text primary key,
  name text not null,
  accent text not null default '#1B4D3E',
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);

create unique index if not exists friends_name_lower_idx on friends (lower(name));

create table if not exists games (
  id text primary key,
  title text not null default 'Majan Night',
  game_date text not null,
  game_time text not null,
  host_name text not null,
  location_name text not null,
  address text not null default '',
  max_players integer,
  notes text not null default '',
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists games_date_idx on games (game_date, game_time);

create table if not exists rsvps (
  game_id text not null references games(id) on delete cascade,
  friend_id text not null references friends(id) on delete cascade,
  status text not null check (status in ('going', 'maybe', 'cant')),
  updated_at timestamptz not null default now(),
  primary key (game_id, friend_id)
);

create table if not exists results (
  game_id text primary key references games(id) on delete cascade,
  winner_kind text not null check (winner_kind in ('individual', 'team')),
  team_name text not null default '',
  winners jsonb not null,
  scores jsonb,
  notes text not null default '',
  recorded_at timestamptz not null default now()
);
