-- What You Got (Dec 27, 2026): a person's own profile, and each studio's list of people, places and gear.
-- Adds two tables and one switch, off; no existing row is changed. The code is safe without it: with the switch
-- missing, nothing about the module shows and nothing reads the tables.
create table if not exists profiles (
  user_id text primary key references users (id) on delete cascade,
  name text not null default '',             -- as they want to be credited; empty means the name on their account
  roles text not null default '[]',          -- JSON: ["Writer", "Director"], as many as they do
  phone text not null default '',
  imdb text not null default '',
  available text not null default '',        -- in their words: "weekends, not in March"
  version integer not null default 1,        -- goes up on every save; a save names the version it started from
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create table if not exists studio_list (
  id text primary key,
  studio_id text references studios (id) on delete cascade,   -- the studio whose list this is on
  user_id text references users (id) on delete cascade,       -- or, for someone's own gear, whose profile it is on
  kind text not null check (kind in ('person', 'place', 'gear')),
  name text not null,
  email text not null default '',            -- people: how the app knows them again on another project
  owner_id text references studio_list (id) on delete cascade,   -- gear that belongs to a person on the list
  details text not null default '{}',        -- JSON: roles, phone, address, parking, where it comes from...
  version integer not null default 1,
  created_by text references users (id),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_by text references users (id),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  archived_at text,                          -- put away; it can be brought back
  check ((studio_id is null) <> (user_id is null)),
  check (user_id is null or kind = 'gear')
);
create index if not exists studio_list_studio on studio_list (studio_id, kind);
create index if not exists studio_list_user on studio_list (user_id);
create unique index if not exists studio_list_email on studio_list (studio_id, email) where kind = 'person' and email <> '';

insert or ignore into app_modules (id, label, phase, enabled) values
  ('studio_list', 'What You Got (your profile, and the studio''s people, places and gear)', 'phase2', 0);
