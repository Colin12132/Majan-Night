alter table game_invites drop constraint if exists game_invites_status_check;

alter table game_invites
  add constraint game_invites_status_check
  check (status in ('invited', 'going', 'maybe', 'cant', 'waitlist'));

create table if not exists notifications (
  id text primary key,
  user_id text not null references users(id) on delete cascade,
  game_id text not null references games(id) on delete cascade,
  message text not null,
  created_at timestamptz not null default now(),
  dismissed_at timestamptz
);

create index if not exists notifications_user_idx on notifications (user_id, dismissed_at, created_at);
