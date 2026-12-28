-- Getting ready to shoot (Dec 27, 2026): crew, rehearsals, places, things, paperwork and food. Adds one table and one switch, off. No
-- existing row or column is touched. The code is safe without this file: with the switch missing, nothing about it shows.

-- One row for a film: only the answers. What the film needs is read from the script, the schedule, What You Got, the cast list and
-- Chain of Title each time.
create table if not exists readies (
  project_id text primary key references projects (id) on delete cascade,
  people text not null default '[]',           -- JSON, all seven lists: see web/src/lib/ready.js
  crew text not null default '[]',
  rehearsals text not null default '[]',
  spots text not null default '[]',
  things text not null default '[]',
  papers text not null default '[]',
  food text not null default '[]',
  diets text not null default '',              -- how many of what, never who
  version integer not null default 1,
  updated_by text references users (id),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

insert or ignore into app_modules (id, label, phase, enabled) values ('ready', 'Get ready to shoot', 'phase2', 0);
