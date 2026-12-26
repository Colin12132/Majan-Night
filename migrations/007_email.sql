alter table users add column if not exists email text;
alter table users add column if not exists email_waitlist_alerts boolean not null default true;
alter table users add column if not exists email_invite_updates boolean not null default true;

create unique index if not exists users_email_lower_idx on users (lower(email)) where email is not null;

create table if not exists password_resets (
  id text primary key,
  user_id text not null references users(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists password_resets_user_idx on password_resets (user_id, expires_at);
