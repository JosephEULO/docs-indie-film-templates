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

1. **Their tables.** `migrations/0002` to `0006` add the new tables and the off switches for the new modules. They add, and change no existing data (0002 also renames one switch label). Run once on the live database, each time with Joey's yes: `npx wrangler d1 migrations apply ifc-production --remote` (or one file at a time with `d1 execute --remote --file`). Until they run, the new tabs stay hidden, because their switches don't exist yet on the live database.
2. **The code.** A push to `claude/project-thread-wbji4d` (Joey's yes) rebuilds the app. The new code is safe to go live before the tables: every new route checks its switch first.
3. **Texts (optional, paid, later).** Call times by text needs an SMS provider. Nothing is set up. If Joey ever wants it: a Twilio account, then `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `TWILIO_FROM` typed in as secrets by Joey. Until then texts wait in the app, unsent.
4. **Weather.** Open-Meteo, free and with no key. Nothing to set up.

## Running it locally

```
npm install
npx wrangler d1 migrations apply ifc-production --local
printf 'AUTH_SECRET=local-only-secret-at-least-32-characters\nDEV_SHOW_CODES=1\nSUPER_ADMIN_EMAILS=you@example.com\n' > .dev.vars
npm run build && npx wrangler dev --local
npm test
```

`DEV_SHOW_CODES=1` shows sign-in codes on screen. Never set it on the live Worker.
