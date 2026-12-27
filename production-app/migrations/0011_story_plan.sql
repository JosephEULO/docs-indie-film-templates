-- Logline, premise and beats (Dec 27, 2026). Adds one table and one switch, off; no existing row is changed.
-- The code is safe without it: with the switch missing, nothing about the module shows and nothing reads the table.
create table if not exists story_plans (
  item_id text primary key references story_items (id) on delete cascade,   -- the idea or script it belongs to; it follows it into a project
  genres text not null default '[]',         -- JSON, up to three, in their words or from the list; empty means not decided
  type text not null default '',             -- Feature, Short, Series... Once there is a project, the project's own type is the one that counts
  minutes integer,                           -- how long they think it runs; an episode's length for a series
  episodes integer,                          -- a series only: episodes in the first season
  angle text not null default '',            -- which version of the idea they chose to tell
  logline text not null default '',
  tries text not null default '[]',          -- JSON: other loglines they wrote and kept
  premise text not null default '',
  beats text not null default '[]',          -- JSON, in order: { id, text, hint, moves, reveals }
  version integer not null default 1,        -- goes up on every save; a save names the version it started from
  updated_by text references users (id),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

insert or ignore into app_modules (id, label, phase, enabled) values
  ('story_plan', 'Logline, premise and beats', 'phase2', 0);
