alter table games add column if not exists visibility text;

update games set visibility = 'invite' where visibility is null;

alter table games alter column visibility set default 'open';

alter table games alter column visibility set not null;
