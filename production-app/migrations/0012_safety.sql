-- Reporting, blocking and accepting the terms (Dec 27, 2026). Both stores ask for these where people write to each other.
-- Adds four tables and two switches, both off; no existing row is changed. The code is safe without it.
create table if not exists content_reports (
  id text primary key,
  reporter_id text not null references users (id),
  kind text not null check (kind in ('comment', 'person', 'studio', 'project', 'story')),
  target_id text not null,
  about_user_id text references users (id),      -- who wrote it, or the person reported
  studio_id text references studios (id) on delete set null,
  reason text not null check (reason in ('harassment', 'hate', 'sexual', 'child_safety', 'violence', 'private_info', 'stolen_work', 'spam', 'other')),
  note text not null default '',                 -- both kept only until the report is closed
  excerpt text not null default '',              -- the words reported
  status text not null default 'open' check (status in ('open', 'closed')),
  outcome text not null default '' check (outcome in ('', 'removed', 'warned', 'nothing_wrong')),
  created_at text not null,
  closed_at text,
  closed_by text references users (id)
);
create index if not exists content_reports_status on content_reports (status, created_at);
create unique index if not exists content_reports_once on content_reports (reporter_id, kind, target_id) where status = 'open';

create table if not exists user_blocks (
  user_id text not null references users (id) on delete cascade,     -- who blocked
  blocked_id text not null references users (id) on delete cascade,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  primary key (user_id, blocked_id)
);

create table if not exists terms_versions (
  version text primary key,                      -- "2027-01-15"
  terms_url text not null,
  privacy_url text not null,
  published_by text references users (id),
  published_at text not null
);
create table if not exists terms_accepted (
  user_id text not null references users (id) on delete cascade,
  version text not null references terms_versions (version),
  accepted_at text not null,
  primary key (user_id, version)
);

insert or ignore into app_modules (id, label, phase, enabled) values
  ('safety', 'Report and block', 'service', 0),
  ('terms', 'Accept the terms before adding anything', 'service', 0);
