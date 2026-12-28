-- Floor plans, storyboards and previs (Dec 27, 2026). Adds three tables and three switches, all off. No existing row or column is
-- touched. The code is safe without this file: with the switches missing, nothing about any of them shows.

-- Every scene's floor plan: one row for a film, with a version so two people can't undo each other's work.
create table if not exists floor_plans (
  project_id text primary key references projects (id) on delete cascade,
  rooms text not null default '[]',            -- JSON, all four: see web/src/lib/floorPlan.js
  things text not null default '[]',
  people text not null default '[]',
  cams text not null default '[]',
  version integer not null default 1,
  updated_by text references users (id),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- The order the shots are cut in, how long each holds, who it's aimed at, and whether the film goes to a live shoot, to AI or to both.
create table if not exists storyboards (
  project_id text primary key references projects (id) on delete cascade,
  cut text not null default '[]',              -- JSON, both: see web/src/lib/previs.js
  frames text not null default '[]',
  way text not null default '',                -- '', 'live', 'ai' or 'mix'
  version integer not null default 1,
  updated_by text references users (id),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- What someone drew on a shot's frame, and the picture they put in it. Kept with the shot, so it goes when the shot goes.
create table if not exists shot_frames (
  shot_id text primary key references shots (id) on delete cascade,
  lines text not null default '[]',            -- JSON: the drawn lines
  small text not null default '',              -- a JPEG, base64, made small on the device first
  large text not null default '',
  updated_by text references users (id),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

insert or ignore into app_modules (id, label, phase, enabled) values ('floor_plans', 'Floor plans', 'phase2', 0);
insert or ignore into app_modules (id, label, phase, enabled) values ('storyboards', 'Storyboards', 'phase2', 0);
insert or ignore into app_modules (id, label, phase, enabled) values ('previs', 'Previs', 'phase2', 0);
