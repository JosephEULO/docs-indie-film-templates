# ifc production: build plan

Last checked against the code and the live app: December 28, 2026.

**In short:** the web app is live with its first modules on. The new React Native app (iPhone, Android and web from one codebase) is built as far as it can go without a lawyer, a Google app and film storage. It is switched off, not live, and has not run on a real phone.

| | Where |
|---|---|
| Live app | https://studio.theindiefilmcollective.org (also https://ifc-production.josepheulo72.workers.dev) |
| Live code | branch `claude/project-thread-wbji4d`. **Every push there rebuilds the live app.** |
| New app | branch `claude/react-native-app`, folder `production-app/native`. Nothing here goes live by itself. |
| How to put things live | `DEPLOY.md` |
| What was done and when | `BUILD-LOG.md` |

`main` is not used for the app.

Rules for every step: each feature is a module with an on/off switch, and new ones start off. Free tools first. Keys and passwords are typed by Joey in the dashboard, never in chat or in this repo. Saving to GitHub needs no question. Going live, a merge, a database change or turning a module on waits for Joey's yes to that exact step.

## 1. Live and switched on

Live version 15 (December 27, 2026), 50 tables, 35 module switches, 16 of them on. The version and the number of tables were read from Cloudflare on December 28; the switches were last read on December 27.

- **Sign-in** through the collective's own production sign-in service: emailed code, Google or Facebook. Moved from the staging service on December 12, and the setting in this repo caught up on December 27.
- **Invite only**: starting a studio is closed unless a Super Admin lets someone in.
- **Studios and projects**: private studios, teammates, Super Admin, the setup wizard.
- **Cast & Crew**: onboarding that follows the actor agreement's delivery flow, timing per person, a guardian for anyone under 18, signing in the app.
- **Script & Breakdown**, **Shot List** (setups A to K), **Call Sheets** (a public link for each person).
- **Chain of Title**, **Deal Memo Rates**, **Timecards** (export only, no payroll in the app), **Expenses & Petty Cash**, **Live Budget Report**, **Script Editor**.
- **Call sheet add-ons**: confirmations, production report, templates, weather and map.

## 2. Live, switched off

| Module | Switch | What it waits on |
|---|---|---|
| Pages along the bottom | `pages` | Joey turning it on |
| Story Department | `story_dept` | Joey turning it on |
| Story guide's place (web version, no AI behind it) | `story_guide` | Leave off. The working guide is in the new app |
| Production business setup | `biz_setup` | Joey turning it on |
| Texting call times | `cs_sms` | A paid text provider |
| App email | `email` | A sender account, and its key typed in by Joey |
| What You Got | `studio_list` | Its tables and switch are live. Its code is not |

## 3. Built in the new app, switched off, not live

Every screen of the web app is in it, plus the modules below. The numbers are the build order's. None of these migrations has been run on the live database. All of it has been tried on made-up productions only.

| No. | Module | Switch | Migration |
|---|---|---|---|
| 3 | Story guide by typing or talking, on each person's own Claude, Gemini or OpenAI key | `story_guide` | 0021 |
| 4 | Logline, premise and beats | `story_plan` | 0013 |
| 5 | Story board, timeline and characters | `story_board` | 0014 |
| 6 | Script beside its beats | `beat_script` | 0015 |
| 7 | Script review, score and lock | `review_lock` | 0022 |
| 8 | Director's vision book | `vision_book` | 0016 |
| 9 | Protect and register a script | `script_registry` | 0023 |
| 11b | A dashboard for each person | `my_dashboard` | 0017 |
| 13 | Dates board | `dates_board` | 0018 |
| 14 | AI breakdown and the shooting schedule | `ai_breakdown`, `schedule` | 0024 |
| 15 | Floor plans, storyboards, previs | `floor_plans`, `storyboards`, `previs` | 0025 |
| 16 | Two budgets | `two_budgets` | 0026 |
| 18 | Casting and the union check | `casting`, `union_check` | 0027 |
| 19 | Get ready to shoot | `ready` | 0028 |
| 20 | Information page, fuller call sheets, digital slate | `info_page`, `cs_plus`, `slate` | 0029 |
| 21 | Post: footage, cuts, effects, color, sound | `footage`, `cuts`, `effects`, `color`, `sound` | 0030 |
| 23 | Marketing kit, the film's page, listings | `marketing`, `film_page`, `listings` | 0031 |
| 24 | Festivals | `festivals` | 0032 |
| 25 | Distribution | `distribution` | 0033 |
| 26 | Cash in, cash out | `obligations` | 0036 |
| 30 | Production binder | `binder` | 0020 |
| 31 | Send it out | `send_out` | 0034 |
| 32 | Archive copy | `archive` | 0035 |
| 34 | Activity log: Super Admins see every studio, an owner sees only their own | `activity_log` | 0019 |
| | Delete my account, report and block, accept the terms | `account_delete`, `safety`, `terms` | 0011, 0012 |

With all of them run, the database would have 108 tables and 72 switches.

**Checks:** 501 automated tests pass on a stand-in for Cloudflare's runtime and database, not on Cloudflare itself. The iPhone and Android versions build. Every screen was looked at in a browser at Mac, iPad, iPhone Duo, Samsung Fold and regular phone sizes.

**Tried only with stand-ins:** every AI answer, the time stamp on a registered script, the hospital finder, email, DaVinci Resolve, uploading a film and sending it to YouTube or Vimeo.

## 4. What's left, and who it waits on

**Joey**
- Say yes to each step of putting the new app live: the migrations, then the code, then each switch.
- Look at the signed-in screens on the live site. Nobody has confirmed them in a browser yet.
- An Expo account to try it on a real phone, then Apple and Google developer accounts for the stores.
- A Google app: Google Calendar (27), Gmail for sending only (28), Google Drive (29), the binder's Drive copy (30) and YouTube (31).
- Film storage on Cloudflare and a Vimeo app that allows uploads (31).
- App email, and a way for challenge teams past the invite-only lock (33). Until email is on, someone who isn't a collective member can't get a sign-in code.
- Choices still open: what the guide does for someone with no key, and whether registering a script written in the app costs extra.

**The lawyer**
- The writer's agreement with the film's company (12), funding and the fundraising page (17), actor packages and the second signature (22).
- The order people are paid in (26), the certificate's wording (9), keeping a finished film after its owner's account is deleted (32), the terms people accept, and the collective's share of distribution (25).

**The build, once those are in**
- 12, 17, 22, 27, 28, 29 and 33.
- Script Editor: seeing words appear as others type, reading aloud, feedback-only access, a closer Celtx export.
- Receipts as uploaded files instead of links (needs file storage).
- Access for people who aren't members. The switch exists and nothing is behind it.

**Fix in the live app before a real shoot** (found by reading the code)
- The phone page of a call sheet can show edits that haven't been sent.
- A revised call sheet breaks the links people already have.
- With more than 50 emails, the rest wait for a daily job.
- The map search finds towns, not street addresses.

The new app's fuller call sheet (`cs_plus`) deals with all four, with street addresses for the United States only.

**On hold by Joey:** branch `claude/project-thread-7c9k01`, with the December agreements and actor delivery dates. Don't merge it.

## 5. Where the details are

- `native/README.md`: what each screen does and which files it lives in.
- `docs/ACCOUNT-DELETION.md` and `docs/REPORT-BLOCK-TERMS.md`.
- Older placeholder switches with nothing of their own behind them: Agreements & Releases, Post & Deliverables, Storyboards (the first one), Locations, Gear, Budget, Daily Production Report, AI Assist, DocuSign signing, and the crew addendum. The newer modules above cover most of them.
- The full build order and the workflow it follows are Joey's private documents.

> History note, 2026-12-28 (DUET-SYNC-210): this file was rewritten in place on 2026-12-28 by commit 4ac6e13. The earlier text is kept in git, at 6b6ccc5 on claude/react-native-app and at 87c8065 on claude/project-thread-wbji4d. From here on it is added to, not rewritten.
>
> Protocol v2.1.0 came in from `main` the same day. `main` still isn't used to run the app. The root records (ARCHITECTURE.md, MODULE-REGISTRY.md, ERROR-LOG.md) now describe it.
