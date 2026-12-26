alter table users add column if not exists email_notifications_enabled boolean not null default true;
alter table users add column if not exists email_friend_requests boolean not null default true;
