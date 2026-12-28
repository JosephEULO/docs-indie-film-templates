-- Invite only (Joey, Dec 27, 2026: "by invite only. That's it."). Decides who can start a studio.
-- Adds two tables and one switch; no existing row is changed. Studios, teams and invited cast and crew stay as they are.
-- Run this before the code goes live. If the code is live without it, nobody but a Super Admin can start a studio.
create table if not exists member_access (
  user_id text primary key references users (id) on delete cascade,
  level text,                                -- the member's level on the community site, as read at their last sign-in there
  level_checked_at text,
  granted_at text,                           -- a Super Admin let this person in
  granted_by text references users (id),
  requested_at text,                         -- they asked for access and nobody has answered yet
  request_note text not null default ''
);
create index if not exists member_access_requested on member_access (requested_at);

-- People a Super Admin invited by email before they had an account. Turns into a grant at their first sign-in.
create table if not exists access_invites (
  email text primary key collate nocase,
  invited_by text not null references users (id),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- This one starts on: it is the restriction Joey asked for, not a new feature for members.
insert or ignore into app_modules (id, label, phase, enabled) values
  ('invite_only', 'Invite only: who can start a studio', 'service', 1);
