# Going live (each step waits for Joey's yes)

Everything below is on Cloudflare's free tier. Steps 1 to 4 and 6 are done; the rest have not been done yet.

1. **Create the database.** Done Dec 2, 2026: D1 database `ifc-production` (id in `wrangler.toml`), eastern North America.
2. **Set up its tables.** Done Dec 2, 2026: `migrations/0001_init.sql` ran once; 23 tables, 25 module switches (5 on: core, cast, script, shots, calls).
3. **Put the code on GitHub.** Done Dec 2, 2026: the `production-app` folder of `indie-film-templates`, on branch `claude/project-thread-wbji4d`.
4. **Connect the Worker to GitHub.** Connected Dec 2, 2026, first build live at https://ifc-production.josepheulo72.workers.dev: Worker `ifc-production` imports `JosephEULO/indie-film-templates`, production branch `claude/project-thread-wbji4d`, root directory `production-app`, build command `npm run build`, deploy command `npx wrangler deploy`. Every push to that branch rebuilds the app.
5. **Secrets, typed by Joey in the dashboard** (Worker > Settings > Variables and Secrets), never in chat:
   - `AUTH_SECRET`: a random string of 32+ characters (signs the emailed codes).
   - `SUPER_ADMIN_EMAILS` (also added as type Secret, so it stays out of the public repo and survives rebuilds): the email address(es) that get Super Admin on first sign-in.
6. **The address.** Done Dec 2, 2026: `studio.theindiefilmcollective.org` is the Worker's Custom Domain (added in the dashboard); `APP_URL` matches it. The workers.dev address still works.
7. **Collective sign-in (emailed code, Google, Facebook).** The app uses the Collective's own sign-in service (the `ifc-data-staging` Worker at `api-staging.theindiefilmcollective.org`), so it needs no Google or Facebook keys of its own and no changes in the Google or Facebook consoles: their callbacks stay on the Collective. The one change: add `https://studio.theindiefilmcollective.org` (and, for testing, `https://ifc-production.josepheulo72.workers.dev`) to that Worker's `ALLOWED_ORIGINS` (comma separated, after what's there), in the dashboard and in the community build's `wrangler.jsonc` so a later community deploy keeps it. Until then Google and Facebook answer `bad_redirect` and the emailed code is refused by the browser (checked Dec 2, 2026).
8. **Email (optional, later).** A free Brevo account (300 emails a day), sender address verified, `BREVO_API_KEY` typed in as a secret by Joey, then Super Admin > Module switches > Email on. Until then the app shows invite and call sheet links to copy.

## Phase 2 modules (built Dec 3, 2026, all off)

Chain of Title, Deal Memo Rates, Timecards, Expenses & Petty Cash, the five call sheet add-ons, Script Editor and Live Budget Report. Each is a module switch that starts off; a Super Admin turns it on in Super Admin > Module switches, and a producer can still switch it off per project.

1. **Their tables.** Done Dec 4, 2026 (Joey's yes): `migrations/0002` to `0006` ran once on the live database, statement by statement through the Cloudflare D1 query tool. 21 new tables and 4 new switches, all off; 0002 also renamed one switch label; no existing data changed. Live D1 has no `d1_migrations` table (0001 to 0006 were run by hand), so do not run `wrangler d1 migrations apply --remote` as it stands: it would try to run 0001 again. A future migration runs with `d1 execute --remote --file` and Joey's yes.
2. **The code.** A push to `claude/project-thread-wbji4d` (Joey's yes) rebuilds the app. The new code is safe to go live before the tables: every new route checks its switch first.
3. **Texts (optional, paid, later).** Call times by text needs an SMS provider. Nothing is set up. If Joey ever wants it: a Twilio account, then `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `TWILIO_FROM` typed in as secrets by Joey. Until then texts wait in the app, unsent.
4. **Weather.** Open-Meteo, free and with no key. Nothing to set up.

## Invite only (built Dec 27, 2026, not live yet)

Starting a studio is closed to everyone except Super Admins, the member level listed in `OPEN_LEVELS` (`worker/src/modules/entry.js`) and people a Super Admin lets in. Others see a request button. Existing studios, teammates and invited cast and crew are not affected.

1. **Its tables.** `migrations/0007_invite_only.sql`: two new tables and the switch `invite_only`, which starts on. Run it first, with `d1 execute --remote --file` and Joey's yes.
2. **The code.** A push to `claude/project-thread-wbji4d`, with Joey's yes. If the code is live without the tables, only Super Admins can start a studio and sign-in still works.
3. **The level** is read from the community site at each sign-in there, so members who are already signed in sign out and back in once.
4. **To open it to all members again:** Super Admin > Module switches > Invite only, off.

## Pages along the bottom and the Story Department (live Dec 27, 2026, switched off)

Three module switches, all off: `pages` (Story, Prep, Shoot, Post and Delivery along the bottom), `story_dept` (napkin ideas and imported scripts) and `story_guide` (the guide's chat). With them off, the app looks and works as it does today.

1. **Its table.** Done Dec 27, 2026 (Joey's yes): `migrations/0008_story_pages.sql` added one table, `story_items`, and the three switches. No existing data changed.
2. **The code.** Done Dec 27, 2026 (Joey's yes): Worker version 14.
3. **Turning it on.** Super Admin > Module switches. `pages` and `story_dept` work alone or together. A producer can switch `pages` off for one project.
4. **The guide.** Its chat has a place on the screen and no AI service behind it, so it can't answer and sends nothing anywhere. Leave `story_guide` off until Joey picks a service. The Talk button uses the browser's own speech recognition, which some browsers don't have; there the button isn't offered and typing works. In Chrome that recognition sends the sound to Google to turn it into text; the app itself never records or keeps sound.

## Production business setup (live Dec 27, 2026, switched off)

One module switch, `biz_setup`, off. When the script is marked done, the app asks "Do you want to prepare this for pre-production?" Yes opens four steps: form the LLC, get the EIN, open the project bank account, set up Wrapbook. It works for a new LLC or a company they already have.

1. **The code.** Done Dec 27, 2026 (Joey's yes): Worker version 15.
2. **Its table.** Done Dec 27, 2026 (Joey's yes): `migrations/0009_business_setup.sql` added one table, `biz_setups`, and the switch, off. No existing data changed.
3. **Turning it on.** Super Admin > Module switches.
4. **What it keeps.** Steps, dates and ticks, the company's name and state. Never a Social Security number, an EIN, a bank account number or a password: the server refuses any text with seven or more digits. The app files nothing and contacts no one, Wrapbook included.
5. **Fees and rules** for New Jersey, New York, the IRS and Wrapbook were read on their own pages on Dec 27, 2026 and sit in `web/src/lib/bizSetup.js`. Read them again now and then, and change `CHECKED` when you do.

## What You Got: your profile and the studio list (tables in Dec 27, 2026; code NOT live)

One module switch, `studio_list`, off. Each person has a profile of their own (name, every role they do, phone, email, IMDb, when they're free, their gear). Each studio has one list of people, places and gear that all its projects pull from.

1. **The code.** On branch `claude/workflow-build-story-department-1liwgi`. It is safe without its tables: with the switch missing, nothing shows and nothing reads them. Goes live only on Joey's yes.
2. **Its tables.** Done Dec 27, 2026 (Joey's yes): `migrations/0010_studio_list.sql` added two tables, `profiles` and `studio_list`, three indexes, and the switch, off. No existing row changed. The switch does nothing until the code is live.
3. **Turning it on.** Super Admin > Module switches. A producer can switch it off for one project.
4. **Who sees what.** A studio's list is only for that studio's team. A profile and its gear show to the studios that person has joined, and are read from the profile, not copied. What a Super Admin changes is logged; what they look at is not.
5. **Email and sign-in** stay with the community account. Nothing from the community site is copied in.

## Running it locally

```
npm install
npx wrangler d1 migrations apply ifc-production --local
printf 'AUTH_SECRET=local-only-secret-at-least-32-characters\nDEV_SHOW_CODES=1\nSUPER_ADMIN_EMAILS=you@example.com\n' > .dev.vars
npm run build && npx wrangler dev --local
npm test
```

`DEV_SHOW_CODES=1` shows sign-in codes on screen. Never set it on the live Worker.
