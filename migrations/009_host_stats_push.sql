alter table player_night_stats add column if not exists entered_by_host boolean not null default false;
alter table player_night_stats add column if not exists recorded_by text references users(id);

alter table users add column if not exists push_notifications_enabled boolean not null default true;
alter table users add column if not exists push_waitlist_alerts boolean not null default true;
alter table users add column if not exists push_invite_updates boolean not null default true;
alter table users add column if not exists push_friend_requests boolean not null default true;

create table if not exists push_subscriptions (
  id text primary key,
  user_id text not null references users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

create index if not exists push_subscriptions_user_idx on push_subscriptions (user_id);
