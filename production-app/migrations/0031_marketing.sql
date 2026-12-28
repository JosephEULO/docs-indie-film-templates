-- Marketing and the film's page (Dec 28, 2026). Adds five tables and three switches, all off. No existing row or column is touched, and a
-- film's page isn't public until a producer puts it up.

-- One sheet for a film's marketing kit. See web/src/lib/marketing.js.
create table if not exists film_kits (
  project_id text primary key references projects (id) on delete cascade,
  tagline text not null default '',
  logline text not null default '',            -- empty means the one in the story plan is used
  short text not null default '',
  long text not null default '',
  statement text not null default '',          -- empty means the one in the vision book is used
  treatment text not null default '',
  year text not null default '',
  minutes text not null default '',
  country text not null default '',
  language text not null default '',
  picture text not null default '',            -- color, black and white, or both
  trailer text not null default '',
  contact text not null default '',
  genres text not null default '[]',
  pics text not null default '[]',             -- JSON: what each picture is, who took it and who's in it
  credits text not null default '[]',          -- JSON: people who aren't in Cast & Crew
  links text not null default '[]',
  version integer not null default 1,
  updated_by text references users (id),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- The posters and stills themselves, already made small. The full-size files stay with the filmmaker.
create table if not exists film_pictures (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  small text not null,                         -- a JPEG in base64
  large text not null,
  created_by text references users (id),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index if not exists film_pictures_project on film_pictures (project_id);

-- Someone's own photo and few words for marketing. It shows nowhere until they say yes, and for someone under 18, until their guardian does.
create table if not exists film_faces (
  person_id text primary key references people (id) on delete cascade,
  project_id text not null references projects (id) on delete cascade,
  small text not null default '',
  large text not null default '',
  w integer not null default 0,
  h integer not null default 0,
  colors text not null default '[]',
  bio text not null default '',
  by_producer integer not null default 0,      -- put in by the producer, and waiting for the person to look at it
  ok_at text,                                  -- when the person said yes
  guardian_ok_at text,
  guardian_token_hash text,
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index if not exists film_faces_project on film_faces (project_id);
create index if not exists film_faces_guardian on film_faces (guardian_token_hash);

-- The film's page: how it looks, its address, and the copy that's public. `snap` is what people see, so typing here never changes it.
create table if not exists film_pages (
  project_id text primary key references projects (id) on delete cascade,
  slug text not null default '',
  address text not null default 'app',         -- app, sub (the name under the film domain) or own
  domain text not null default '',
  look text not null default 'poster',
  ground text not null default 'dark',
  color text not null default '',
  hide text not null default '[]',
  snap text,
  live_at text,
  live_by text references users (id),
  version integer not null default 1,
  updated_by text references users (id),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create unique index if not exists film_pages_slug on film_pages (slug) where slug <> '';

-- Where the film is listed and who has been written to. See web/src/lib/listings.js.
create table if not exists film_listings (
  project_id text primary key references projects (id) on delete cascade,
  outline text not null default '',            -- IMDb's short plot
  proof text not null default '',              -- a page by somebody else that shows the film exists
  imdb text not null default '',
  imdb_link text not null default '',
  mdb text not null default '',
  pitch text not null default '',
  press text not null default '[]',
  version integer not null default 1,
  updated_by text references users (id),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

insert or ignore into app_modules (id, label, phase, enabled) values
  ('marketing', 'Marketing kit', 'phase2', 0),
  ('film_page', 'The film''s page', 'phase2', 0),
  ('listings', 'Listings and press', 'phase2', 0);
