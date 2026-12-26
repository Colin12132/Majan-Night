create table if not exists users (
  id text primary key,
  username text not null,
  display_name text not null,
  password_hash text not null,
  accent text not null default '#1B4D3E',
  created_at timestamptz not null default now()
);

create unique index if not exists users_username_lower_idx on users (lower(username));

create table if not exists sessions (
  id text primary key,
  user_id text not null references users(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists sessions_user_idx on sessions (user_id);

create table if not exists friendships (
  id text primary key,
  requester_id text not null references users(id) on delete cascade,
  addressee_id text not null references users(id) on delete cascade,
  status text not null check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  unique (requester_id, addressee_id)
);

create index if not exists friendships_addressee_idx on friendships (addressee_id, status);

alter table games add column if not exists created_by text references users(id);

create table if not exists game_invites (
  game_id text not null references games(id) on delete cascade,
  user_id text not null references users(id) on delete cascade,
  status text not null check (status in ('invited', 'going', 'maybe', 'cant')),
  updated_at timestamptz not null default now(),
  primary key (game_id, user_id)
);
