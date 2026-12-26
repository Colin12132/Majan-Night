create table if not exists game_invite_requests (
  game_id text not null references games(id) on delete cascade,
  user_id text not null references users(id) on delete cascade,
  status text not null check (status in ('pending', 'approved', 'declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (game_id, user_id)
);

create index if not exists game_invite_requests_game_idx on game_invite_requests (game_id, status);
