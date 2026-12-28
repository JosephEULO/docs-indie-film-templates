-- The director's vision book (Dec 27, 2026). Adds two tables and one switch, off; no existing row is changed. It needs 0008.
-- The code is safe without it: with the switch missing, nothing about the module shows and nothing reads the tables.
create table if not exists vision_books (
  item_id text primary key references story_items (id) on delete cascade,   -- the idea or script it belongs to; it follows it into a project
  feel text not null default '',             -- how the film should feel, in a line
  statement text not null default '',        -- the director's statement
  looks text not null default '[]',          -- JSON, in order: { id, name, feel, colors, light, camera, pics }
  refs text not null default '[]',           -- JSON, in order: { id, note, from, w, h, colors } for a picture, { id, note, url } for a link
  scenes text not null default '[]',         -- JSON: { id: the scene's number, look, head: its heading when the look was given }
  version integer not null default 1,        -- goes up on every save; a save names the version it started from
  updated_by text references users (id),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
-- Reference pictures, made small on the phone or computer before they're sent. When the app has a file store, they move there.
create table if not exists vision_pictures (
  id text primary key,
  item_id text not null references story_items (id) on delete cascade,
  small text not null,                       -- a JPEG in base64, for the wall
  large text not null,                       -- the same picture, big enough to fill a panel
  created_by text references users (id),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index if not exists vision_pictures_item on vision_pictures (item_id);

insert or ignore into app_modules (id, label, phase, enabled) values
  ('vision_book', 'Director''s vision book', 'phase2', 0);
