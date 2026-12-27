-- The AI breakdown and the shooting schedule (Dec 27, 2026). Adds three tables and one switch, off. One existing row changes: the switch
-- called 'schedule', which has been in the list since the first migration with nothing behind it, gets its new name and moves up with the
-- modules that are built. It stays off. No other row is changed. The AI breakdown also needs the story guide (0021), because it reads on
-- the asker's own AI key. The code is safe without this file: with the switches missing, nothing about either shows.

-- What the AI found in a scene and nobody has answered yet, and what they said no to, so it isn't suggested twice. Kept by scene number,
-- like the tags, so a new draft of the script doesn't lose it.
create table if not exists breakdown_ideas (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  scene_number text not null,
  kind text not null,                          -- one of the breakdown's own kinds, or 'flag' for something hard to get
  label text not null,
  have text not null default '',               -- its name on the studio's list, when the studio already has it
  why text not null default '',                -- for a flag: why it's hard to get
  instead text not null default '',            -- for a flag: a way to keep the scene without it
  said text not null default '',               -- '' waiting, 'yes' or 'no'
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index if not exists breakdown_ideas_project on breakdown_ideas (project_id, scene_number);

-- Which scenes it has read, and a mark of the words it read, so a rewritten scene can be read again.
create table if not exists breakdown_reads (
  project_id text not null references projects (id) on delete cascade,
  scene_number text not null,
  mark text not null,
  read_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  primary key (project_id, scene_number)
);

-- The shooting schedule: one row for a film, saved whole, with a version so two people can't undo each other's work.
create table if not exists shoot_plans (
  project_id text primary key references projects (id) on delete cascade,
  days text not null default '[]',             -- JSON, see web/src/lib/shootPlan.js
  per_day integer not null default 32,         -- how much to shoot in a day, in eighths of a page
  off text not null default '[0]',             -- JSON: the days of the week nobody shoots, 0 for Sunday
  version integer not null default 1,
  updated_by text references users (id),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

insert or ignore into app_modules (id, label, phase, enabled) values ('ai_breakdown', 'AI breakdown, for you to approve', 'phase2', 0);
insert or ignore into app_modules (id, label, phase, enabled) values ('schedule', 'Shooting schedule', 'phase2', 0);
update app_modules set label = 'Shooting schedule', phase = 'phase2' where id = 'schedule';
