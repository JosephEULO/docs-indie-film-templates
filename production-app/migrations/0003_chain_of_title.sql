-- Chain of Title (module 'cot', off until a Super Admin turns it on).
-- It reads the cast and crew agreements already on file; these tables hold only what's new: the project's shared
-- deal details, outside rights (music, locations, releases...), the studio's own lawyer-approved templates, and
-- the producer's overrides of a check, with the reason.

create table if not exists cot_settings (
  project_id text primary key references projects (id) on delete cascade,
  defaults text not null default '{}',       -- JSON: production company, producer, IP owner, governing law, locations...
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create table if not exists cot_templates (
  id text primary key,
  studio_id text not null references studios (id) on delete cascade,
  name text not null,
  category text not null,
  link text not null default '',             -- https link to the studio's own document (no file storage yet)
  lawyer_approved integer not null default 0,
  note text not null default '',
  created_by text not null references users (id),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index if not exists cot_templates_studio on cot_templates (studio_id);

create table if not exists cot_items (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  category text not null,
  title text not null,
  party text not null default '',            -- who grants the right: the location owner, the band, the writer...
  status text not null default 'needed' check (status in ('needed', 'requested', 'received', 'signed', 'not_needed')),
  signed_on text,
  expires_on text,
  terms text not null default '',            -- territory, term, media, fee
  link text not null default '',             -- https link to the signed copy
  note text not null default '',
  template_id text references cot_templates (id) on delete set null,
  created_by text not null references users (id),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index if not exists cot_items_project on cot_items (project_id);

create table if not exists cot_overrides (
  person_id text not null references people (id) on delete cascade,
  check_key text not null,
  reason text not null,
  by_user text not null references users (id),
  at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  primary key (person_id, check_key)
);
