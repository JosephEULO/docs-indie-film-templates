-- Script Editor (module 'editor', off by default): screenplays written in the app, their saved versions,
-- comments on lines, and who has a script open. The module switch row already exists from 0001.

create table if not exists editor_docs (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  title text not null,
  content text not null,                     -- JSON: { titlePage, elements: [{ id, type, text, sceneNumber, omitted, revision }] }
  version integer not null default 1,        -- goes up on every save; a save names the version it started from
  size integer not null default 0,           -- bytes of content
  page_count integer not null default 0,
  scene_count integer not null default 0,
  scenes_locked integer not null default 0,
  revision_sets text not null default '[]',  -- JSON: [{ name, startedAt, startedBy }] in the order they were started
  revision_active integer not null default 0,
  autosaves integer not null default 0,      -- saves since the last automatic snapshot
  created_by text not null references users (id),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_by text references users (id),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  archived_at text
);
create index if not exists editor_docs_project on editor_docs (project_id, updated_at);

-- Snapshots: named by a writer, automatic every few saves, and taken before a restore, a lock or a new
-- revision set. Restoring copies a snapshot back as a new version; snapshots are never deleted.
create table if not exists editor_versions (
  id integer primary key autoincrement,
  doc_id text not null references editor_docs (id) on delete cascade,
  version integer not null,
  label text not null default '',
  kind text not null check (kind in ('created', 'manual', 'auto', 'restore', 'revision', 'lock')),
  content text not null,
  size integer not null default 0,
  created_by text references users (id),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index if not exists editor_versions_doc on editor_versions (doc_id, id);

-- Comments hang off a line by its element id. Replies point at the first comment of the thread.
create table if not exists editor_comments (
  id integer primary key autoincrement,
  doc_id text not null references editor_docs (id) on delete cascade,
  element_id text not null,
  parent_id integer references editor_comments (id) on delete cascade,
  body text not null,
  quote text not null default '',
  author_id text not null references users (id),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  resolved_at text,
  resolved_by text references users (id)
);
create index if not exists editor_comments_doc on editor_comments (doc_id, id);

-- Who has a script open: a heartbeat every ~20 seconds. Live cursors are for later.
create table if not exists editor_presence (
  doc_id text not null references editor_docs (id) on delete cascade,
  user_id text not null references users (id),
  editing integer not null default 0,
  seen_at text not null,
  primary key (doc_id, user_id)
);
