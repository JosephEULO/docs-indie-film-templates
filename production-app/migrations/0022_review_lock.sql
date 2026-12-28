-- Review and lock (Dec 27, 2026). Adds two tables, three columns to editor_docs and one switch, off; no existing row is changed. It needs
-- 0006. The review itself also needs the story guide (0021), because it answers on the asker's own AI key.
-- The code is safe without it: with the switch missing, nothing about the module shows, and a script without these columns reads as not
-- locked. A lock outlives the switch: a script that was locked stays locked if the module is switched off later.

-- What a review said about a script, kept so the next score can stand beside the last one. The key that paid for it is never here.
create table if not exists script_reviews (
  id text primary key,
  doc_id text not null references editor_docs (id) on delete cascade,
  version integer not null,                  -- the save it read
  asked_by text references users (id),
  service text not null default '',          -- claude, gemini or openai
  method text not null default '',           -- the way of telling a story it was judged by
  score integer not null,                    -- out of 100, the average of the four parts in `reply`
  reply text not null,                       -- JSON, see web/src/lib/review.js
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index if not exists script_reviews_doc on script_reviews (doc_id, created_at);

-- Whether the app may ask a person about each scene as they finish it. No row means yes.
create table if not exists script_asks (
  user_id text primary key references users (id) on delete cascade,
  scenes integer not null default 1
);

alter table editor_docs add column writer_id text references users (id);   -- who locks it; empty means whoever started it
alter table editor_docs add column locked_at text;                         -- the day the White draft was locked. It never comes off
alter table editor_docs add column locked_by text references users (id);

insert or ignore into app_modules (id, label, phase, enabled) values
  ('review_lock', 'Script review, score and lock', 'phase2', 0);
