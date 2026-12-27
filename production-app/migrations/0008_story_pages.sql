-- The workflow layout and the Story Department (Dec 27, 2026). Adds one table and three switches, all off;
-- no existing row is changed. The code is safe without it: with the switches missing, everything stays as it was.
create table if not exists story_items (
  id text primary key,
  studio_id text not null references studios (id) on delete cascade,
  kind text not null check (kind in ('napkin', 'script')),   -- a napkin idea, or a script written somewhere else
  title text not null default '',            -- a working title, only if they want one
  body text not null default '',             -- the idea in the writer's words (a script's notes)
  filename text not null default '',         -- scripts: the file it came from
  format text not null default '',
  page_count integer,
  scene_count integer not null default 0,
  scenes text not null default '[]',         -- scripts: JSON scenes, read from the file in the browser
  warnings text not null default '[]',
  version integer not null default 1,        -- goes up on every save; a save names the version it started from
  project_id text references projects (id) on delete set null,   -- set once it becomes a project
  created_by text not null references users (id),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_by text references users (id),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  archived_at text                           -- put away; it can be brought back
);
create index if not exists story_items_studio on story_items (studio_id, updated_at);
create index if not exists story_items_project on story_items (project_id);

insert or ignore into app_modules (id, label, phase, enabled) values
  ('pages', 'Pages along the bottom (Story, Prep, Shoot, Post, Delivery)', 'phase2', 0),
  ('story_dept', 'Story Department (napkin ideas and imported scripts)', 'phase2', 0),
  ('story_guide', 'Story guide chat (needs an AI service)', 'phase2', 0);
