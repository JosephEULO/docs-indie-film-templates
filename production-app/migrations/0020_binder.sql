-- The production binder (Dec 27, 2026): the whole project as a ZIP of folders. Adds one switch, off, and one small table; no existing row
-- is changed. The binder itself is put together on the phone or computer that asks for it and isn't kept here. This only keeps where the
-- footage is stored, which people type in because footage is too big to pack, and who last took a copy. The code is safe without this file.
create table if not exists binders (
  project_id text primary key references projects (id) on delete cascade,
  footage text not null default '[]',        -- JSON: [{ id, what, where, note }]
  version integer not null default 0,
  taken_at text,
  taken_by text references users (id) on delete set null,
  updated_by text references users (id) on delete set null,
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

insert or ignore into app_modules (id, label, phase, enabled) values ('binder', 'Production binder', 'phase2', 0);
