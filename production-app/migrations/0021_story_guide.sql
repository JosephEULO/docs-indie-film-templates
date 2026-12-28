-- The story guide on each person's own AI account (Dec 27, 2026). Adds one table, and puts new words on the guide's own switch, which
-- stays as it was (off). No other row is changed. The conversation itself is never kept: only the key that lets it happen.
-- The key is stored sealed (AES-GCM, with a key made from AUTH_SECRET), and the app only ever shows its last four characters. If
-- AUTH_SECRET is ever changed, keys added before that can't be opened any more and people are asked to add theirs again.
create table if not exists ai_keys (
  user_id text not null references users (id) on delete cascade,
  service text not null check (service in ('claude', 'gemini', 'openai')),
  sealed text not null,
  last4 text not null default '',
  in_use integer not null default 0,         -- the one their guide answers with
  trouble text not null default '',          -- why it stopped working: 'key' (refused) or 'credit' (their account there has run out)
  added_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  used_at text,
  primary key (user_id, service)
);
update app_modules set label = 'Story guide chat (each person adds their own AI key)' where id = 'story_guide';
