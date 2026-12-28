-- Post (Dec 28, 2026): the footage and its copies, and the sheet for cuts, effects, color and sound. Adds four tables and five switches, all
-- off. No existing row or column is touched. No footage is stored: only what each file is called, what's in it, and where it is.

-- A memory card, or a recorder's folder, and the copies made of it.
create table if not exists footage_cards (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  name text not null,                          -- "A001"
  cam text not null default 'A',               -- A, B, C, sound or other
  shot_on text not null default '',
  root text not null default '',               -- where its folder is on the computer that edits
  folder text not null default '',             -- what the folder is called
  drives text not null default '[]',           -- JSON: the copies, and when each was checked
  note text not null default '',
  gone integer not null default 0,
  changed_at text not null,
  by_user text references users (id)
);
create index if not exists footage_cards_project on footage_cards (project_id);

-- One clip. A take's scene, who's in it and its mark stay on the slate. The app makes the id, so the same clip sent twice is still one.
create table if not exists footage_clips (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  card_id text not null,
  take_id text not null default '',
  data text not null,                          -- JSON: see cleanClip in web/src/lib/footage.js
  gone integer not null default 0,
  changed_at text not null,
  by_user text references users (id)
);
create index if not exists footage_clips_project on footage_clips (project_id, card_id);

-- The frame rate and size the film is edited at.
create table if not exists footage_setups (
  project_id text primary key references projects (id) on delete cascade,
  fps real not null,
  size text not null,
  updated_by text references users (id),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- One sheet for a film. See web/src/lib/postPlan.js.
create table if not exists post_plans (
  project_id text primary key references projects (id) on delete cascade,
  latest text not null default '',
  cuts text not null default '[]',
  notes text not null default '[]',
  marks text not null default '[]',
  shots text not null default '[]',
  titles text not null default '[]',
  jobs text not null default '[]',
  lines text not null default '[]',
  music text not null default '[]',
  looks text not null default '[]',
  version integer not null default 1,
  updated_by text references users (id),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

insert or ignore into app_modules (id, label, phase, enabled) values
  ('footage', 'Footage and backups', 'phase2', 0),
  ('cuts', 'Cuts and locks', 'phase2', 0),
  ('effects', 'Effects and titles', 'phase2', 0),
  ('color', 'Color', 'phase2', 0),
  ('sound', 'Sound', 'phase2', 0);
