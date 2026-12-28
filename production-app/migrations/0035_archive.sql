-- The archive copy of a finished film (Dec 28, 2026). Adds two tables and one switch, off. No existing row or column is touched.
-- Neither table points at a project or a studio with a link the database enforces, so a copy stays when they're deleted. What goes in and
-- what stays out is in web/src/lib/archive.js.
create table if not exists film_archive (
  id text primary key,
  project_id text not null unique,             -- the project it was made from, which may be gone
  studio_id text not null,
  studio_name text not null default '',        -- as it was on the day, for when the studio is gone
  title text not null,
  year text not null default '',
  type text not null default '',
  minutes text not null default '',
  logline text not null default '',
  credits text not null default '[]',          -- JSON: jobs and names, only people who signed
  script text not null default '',             -- JSON: its title and how many pages, or empty
  film text not null default '',               -- JSON: the file's name, size and picture, or empty
  film_key text not null default '',           -- where the film is in the store. The same file the project uses, not a second one
  poster text not null default '',             -- a small JPEG in base64, for the shelf
  made_from text not null default '{}',        -- JSON: which file, script and picture it was made from, to notice when they change
  how text not null default 'producer',        -- producer, or deletion when the app kept it because the studio was being erased
  kept_by text,
  kept_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index if not exists film_archive_studio on film_archive (studio_id);
create table if not exists film_archive_papers (
  copy_id text not null references film_archive (id) on delete cascade,
  what text not null,                          -- script (JSON) or poster (a large JPEG in base64)
  body text not null,
  primary key (copy_id, what)
);

insert or ignore into app_modules (id, label, phase, enabled) values ('archive', 'Archive copy', 'phase2', 0);
