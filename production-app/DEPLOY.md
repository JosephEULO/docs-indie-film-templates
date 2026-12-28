# Going live (each step waits for Joey's yes)

Last checked December 28, 2026: live version 15, 50 tables, 35 module switches. Everything below is on Cloudflare's free tier. Steps 1 to 7 are done; email (step 8) is not set up.

1. **Create the database.** Done Dec 2, 2026: D1 database `ifc-production` (id in `wrangler.toml`), eastern North America.
2. **Set up its tables.** Done Dec 2, 2026: `migrations/0001_init.sql` ran once; 23 tables, 25 module switches (5 on: core, cast, script, shots, calls).
3. **Put the code on GitHub.** Done Dec 2, 2026: the `production-app` folder of `indie-film-templates`, on branch `claude/project-thread-wbji4d`.
4. **Connect the Worker to GitHub.** Connected Dec 2, 2026, first build live at https://ifc-production.josepheulo72.workers.dev: Worker `ifc-production` imports `JosephEULO/indie-film-templates`, production branch `claude/project-thread-wbji4d`, root directory `production-app`, build command `npm run build`, deploy command `npx wrangler deploy`. Every push to that branch rebuilds the app.
5. **Secrets.** Done Dec 3, 2026, typed by Joey in the dashboard (Worker > Settings > Variables and Secrets), never in chat:
   - `AUTH_SECRET`: a random string of 32+ characters (signs the emailed codes).
   - `SUPER_ADMIN_EMAILS` (also added as type Secret, so it stays out of the public repo and survives rebuilds): the email address(es) that get Super Admin on first sign-in.
6. **The address.** Done Dec 2, 2026: `studio.theindiefilmcollective.org` is the Worker's Custom Domain (added in the dashboard); `APP_URL` matches it. The workers.dev address still works.
7. **Collective sign-in (emailed code, Google, Facebook).** Done: the app uses the Collective's own production sign-in service at `api.theindiefilmcollective.org` (`COMMUNITY_API_URL` in `wrangler.toml`). The live app moved there from the staging service on Dec 12, 2026, and this repo's setting was brought in line on Dec 27. It needs no Google or Facebook keys of its own: their callbacks stay on the Collective. The studio address is on that service's allowed list (`ALLOWED_ORIGINS`); if it ever drops off, Google and Facebook answer `bad_redirect` and the emailed code is refused by the browser. The phone apps need the same service to accept the app's own return address before Google and Facebook work there.
8. **Email (optional, later).** A free Brevo account (300 emails a day), sender address verified, `BREVO_API_KEY` typed in as a secret by Joey, then Super Admin > Module switches > Email on. Until then the app shows invite and call sheet links to copy.

## Phase 2 modules (live Dec 4, 2026, on except texting)

Chain of Title, Deal Memo Rates, Timecards, Expenses & Petty Cash, the five call sheet add-ons, Script Editor and Live Budget Report. Each is a module switch. All were turned on Dec 4, 2026 (Joey's yes) except texting, which has no provider. A producer can still switch any of them off for one project.

1. **Their tables.** Done Dec 4, 2026 (Joey's yes): `migrations/0002` to `0006` ran once on the live database, statement by statement through the Cloudflare D1 query tool. 21 new tables and 4 new switches, all off; 0002 also renamed one switch label; no existing data changed. Live D1 has no `d1_migrations` table (0001 to 0006 were run by hand), so do not run `wrangler d1 migrations apply --remote` as it stands: it would try to run 0001 again. A future migration runs with `d1 execute --remote --file` and Joey's yes.
2. **The code.** Done Dec 4, 2026 (Joey's yes).
3. **Texts (optional, paid, later).** Call times by text needs an SMS provider. Nothing is set up. If Joey ever wants it: a Twilio account, then `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `TWILIO_FROM` typed in as secrets by Joey. Until then texts wait in the app, unsent.
4. **Weather.** Open-Meteo, free and with no key. Nothing to set up.

## Invite only (live Dec 27, 2026, switched on)

Starting a studio is closed to everyone except Super Admins, the member level listed in `OPEN_LEVELS` (`worker/src/modules/entry.js`) and people a Super Admin lets in. Others see a request button. Existing studios, teammates and invited cast and crew are not affected.

1. **Its tables.** Done Dec 27, 2026 (Joey's yes): `migrations/0007_invite_only.sql` added two tables and the switch `invite_only`, on.
2. **The code.** Done Dec 27, 2026 (Joey's yes): Worker version 13.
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

1. **The code.** On branch `claude/workflow-build-story-department-1liwgi`, and in the React Native app on `claude/react-native-app`. It is safe without its tables: with the switch missing, nothing shows and nothing reads them. Goes live only on Joey's yes.
2. **Its tables.** Done Dec 27, 2026 (Joey's yes): `migrations/0010_studio_list.sql` added two tables, `profiles` and `studio_list`, three indexes, and the switch, off. No existing row changed. The switch does nothing until the code is live.
3. **Turning it on.** Super Admin > Module switches. A producer can switch it off for one project.
4. **Who sees what.** A studio's list is only for that studio's team. A profile and its gear show to the studios that person has joined, and are read from the profile, not copied. What a Super Admin changes is logged; what they look at is not.
5. **Email and sign-in** stay with the community account. Nothing from the community site is copied in.

## The React Native app (built, NOT live)

On branch `claude/react-native-app`: the new app in `native/`, the server parts of the new modules, and migrations 0011 to 0036. Nothing here has been done. Each step needs Joey's own yes, in this order.

1. **Before anything:** check the live branch hasn't moved, run every test, and back up the live database. `BUILD-PLAN.md` says what each module still waits on.
2. **The tables.** Migrations 0011 to 0036, one file at a time and in order, with `d1 execute --remote --file`. Together they add 58 tables and 37 switches, all off. They haven't been tried on Cloudflare's own database, so try them on a copy first.
3. **The server code.** A push to `claude/project-thread-wbji4d` rebuilds the live app. New routes check their switch first, so with everything off the site should work as it does today. The daily run becomes a run every ten minutes too, for call sheets set to go out later.
4. **The web version of the new app.** Today's build still serves the pages in `web/`. Swapping them for the new app is its own step and hasn't been set up.
5. **Phones.** An Expo account to try it on a real phone, then Apple and Google developer accounts for the stores. All three are Joey's to open.
6. **Switches**, one at a time, in Super Admin > Module switches. What some of them need first:
   - The AI modules: nothing to buy. Each person adds their own key in the app.
   - `send_out`: a private film bucket on Cloudflare, plus a Google app and a Vimeo app (the names are in `wrangler.toml`; Joey types the values in the dashboard).
   - `terms`: the lawyer's text at two web addresses.
   - `account_delete` and `safety`: see `docs/`.
   - `script_registry`, `archive` and `obligations`: a lawyer's look first.

## Running it locally

```
npm install
npx wrangler d1 migrations apply ifc-production --local
printf 'AUTH_SECRET=local-only-secret-at-least-32-characters\nDEV_SHOW_CODES=1\nSUPER_ADMIN_EMAILS=you@example.com\n' > .dev.vars
npm run build && npx wrangler dev --local
npm test
```

`DEV_SHOW_CODES=1` shows sign-in codes on screen. Never set it on the live Worker.

> History note, 2026-12-28 (DUET-SYNC-210): this file was rewritten in place on 2026-12-28 by commit 4ac6e13. The earlier text is kept in git, at 6b6ccc5 on claude/react-native-app and at 87c8065 on claude/project-thread-wbji4d. From here on it is added to, not rewritten.
