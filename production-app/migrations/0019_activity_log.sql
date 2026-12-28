-- The activity log for every studio and account (Dec 27, 2026). Adds one switch, off, one small table and three indexes; no existing row
-- is changed. The log itself has been kept since the first migration. This only makes it quick to read by studio, by account and by
-- what was done, and remembers how far each Super Admin has read, so what's new can be told apart. The code is safe without this file.
create table if not exists activity_seen (
  user_id text primary key references users (id) on delete cascade,
  last_id integer not null default 0,          -- the newest entry they've seen
  at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index if not exists activity_studio on activity_log (studio_id, id);
create index if not exists activity_actor on activity_log (actor_id, id);
create index if not exists activity_action on activity_log (action, id);

insert or ignore into app_modules (id, label, phase, enabled) values ('activity_log', 'Activity log for every studio and account', 'phase2', 0);
