alter table games add column if not exists ended_at timestamptz;

update games
set ended_at = results.recorded_at
from results
where results.game_id = games.id
  and games.ended_at is null;

create table if not exists player_night_stats (
  game_id text not null references games(id) on delete cascade,
  user_id text not null references users(id) on delete cascade,
  games_played integer not null default 0,
  wins integer not null default 0,
  losses integer not null default 0,
  ties integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (game_id, user_id),
  check (games_played >= 0),
  check (wins >= 0),
  check (losses >= 0),
  check (ties >= 0),
  check (wins + losses + ties <= games_played)
);
