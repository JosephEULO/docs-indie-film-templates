# ifc production: build plan

Live at **https://studio.theindiefilmcollective.org** (also https://ifc-production.josepheulo72.workers.dev).
Code: `production-app/` in `josepheulo/indie-film-templates`, branch `claude/project-thread-wbji4d`. Every push to that branch rebuilds the live app on Cloudflare (Workers Builds). `main` is not used for the app.

Rules for every step: each feature is a module with an on/off switch and starts off; free tools first; keys and passwords are typed by Joey in the dashboard, never in chat; no push, merge or database change without Joey's yes to that exact step.

Last updated Dec 27, 2026 (the section on Joey's workflow; the rest is from Dec 4).

## Done

**Hosting and data**
- Cloudflare Worker `ifc-production` serves the React app and the `/api` routes (free plan).
- Own D1 database `ifc-production`: 44 tables, 29 module switches. Migrations 0001 (Dec 2) and 0002 to 0006 (Dec 4) applied by hand. There is no `d1_migrations` table, so run future migrations one file at a time (see DEPLOY.md).
- Custom address studio.theindiefilmcollective.org (step 6 in DEPLOY.md).
- Secrets `AUTH_SECRET` and `SUPER_ADMIN_EMAILS` typed in by Joey; sign-in switched on Dec 3.

**Sign-in**
- Collective members sign in through the Collective's own sign-in service (emailed code, Google, Facebook), currently the staging service at api-staging.theindiefilmcollective.org, which allows the studio address.

**MVP modules (on)**
- Studios and studio dashboard, with private studios, teammates and Super Admin.
- Project setup wizard.
- Cast & Crew with onboarding that follows the actor agreement delivery flow; per-person delivery timing; guardian flow for minors; in-app signing (DocuSign switch planned, off).
- Script & Breakdown (upload in supported script formats, breakdown by category).
- Shot List (setups A to K, grouped shots, cameras).
- Call Sheets (builder, publish, public link per person).

**Phase 2 and 3 modules (built Dec 3, live Dec 4, all off)**
- Chain of Title: checks every agreement and signature, suggests fixes from the project's shared details, blocks a deal memo with gaps (logged overrides), rights and releases, studio templates, packet CSV and print. Lawyer-approved agreements stay word for word; crew and actors get copy and credit but can't revoke work-for-hire or release.
- Deal Memo Rates: rates, kit fees, overtime and meal penalty rules.
- Timecards: crew enter hours, department and producer approval, payroll CSV export (no payroll in the app).
- Expenses & Petty Cash: submit, approve, reimburse, petty cash floats per holder.
- Call sheet add-ons: confirmations and resend; production report; weather, sunrise and map from free services (Open-Meteo); studio templates; call times by text (built, no provider).
- Script Editor: screenplay writing with auto line types, versions, comments, revision colors, locked scene numbers, presence; exports PDF, FDX, Fountain, DOCX, RTF, TXT, HTML, CSV, JSON, Celtx (best effort); sends to Script & Breakdown.
- Live Budget Report: budget lines against actuals from timecards and expenses.

**Checks**
- 81 automated tests pass; the new code was also checked against the old database. A click-through preview with a sample production: https://claude.ai/artifact/6UrboTzCPnhJ2QgihVu4Ws.

## The app around Joey's workflow (Dec 27, 2026)

Worked on in branch `claude/workflow-build-story-department-1liwgi`. The first three modules went live as Worker version 14 and production business setup as version 15, all off, with their tables in (DEPLOY.md).

- **Pages along the bottom** (`pages`): Story, Prep, Shoot, Post, Delivery, left to right. Existing screens sit under the page where they're used; the map is one list in `web/src/lib/pages.js`. The page names and the grouping are a proposal, not Joey's words.
- **Story Department** (`story_dept`): Napkin Ideas has no required fields. Imported scripts are kept apart. Either becomes a project at any time (a working choice), with nothing required, and an imported script brings its scenes along.
- **Story guide** (`story_guide`): the chat's place, not connected to any AI service. It keeps nothing.
- **Production business setup** (`biz_setup`): starts when someone marks the script done, in the Script Editor or Script & Breakdown. The app had no such mark, so this module adds one; the review-and-lock module can set the same mark later. A producer or owner answers the question. Four steps, any of which can be opened early.
- **What You Got** (`studio_list`, not live): a person's profile with as many roles as they do, and the studio's list of people, places and gear. Add someone to a project from the list, bring in people already on past projects, and pick a place to fill the call sheet. Only the role and the agreement are new on each project. Working choices: the producer and the person can both type details, gear belongs to a person or the studio, and availability is plain words for now.

Not checked: signed-in screens on the live site, talking by voice, choosing a file in the browser, and real folding devices.

The order for everything after this, one module at a time, is in Joey's private build order document.

## Left to do

**Before launch (each needs Joey's yes)**
1. Joey's own sign-in test at studio, landing as Super Admin.
2. Switch the app from the staging sign-in service to the Collective's production one (one-line change in `wrangler.toml`) and add the studio address to the production service's allowed list (community build).
3. Turn on the modules Joey wants, in Super Admin > Module switches.

**Optional**
- Email (step 8): free Brevo account, `BREVO_API_KEY` typed by Joey, then the Email switch. Until then links are copied by hand.
- Texting: a paid SMS provider (Twilio secrets typed by Joey). Until then texts wait unsent.

**Gaps in built modules**
- Script Editor: no live cursors for co-writers yet (presence shows who is in the script); Celtx export is best effort.
- Expenses: receipts are links, not uploaded files (needs file storage, e.g. Cloudflare R2).

**Planned modules (switch exists, not built)**
- Agreements & Releases, Post & Deliverables, Budget, Schedule / Stripboard, Storyboards, Locations, Gear, Daily Production Report, AI Assist, DocuSign signing, Work Copy & Credit addendum (waiting on lawyer review), paid access for non-members.

## Open decisions (Joey)
- Which modules to turn on first, and when.
- When to move to the production sign-in service.
- Whether to add email (free) and texting (paid).
- Which planned module to build next.
- SetHero screenshots for the call sheet look (promised, not received).

## React Native (started December 27, 2026, own branch, not live)

The app moves to one React Native codebase for iPhone, Android and the web, in `native/`. No new web screens are being built; the live site stays as it is. The first piece is sign-in, the studio dashboard, the five pages and the module switches. The Story Department, Production Business Setup, What You Got (with your profile), Cast & Crew, Script & Breakdown, the Shot List, Call Sheets, Chain of Title, Rates & Timecards, Expenses, the Budget Report and the Script Editor have come across too, so every earlier module is in. New modules come next, in the build order, each with its off switch. The first is in: **Logline, premise and beats** (`story_plan`, table and switch in `migrations/0013_story_plan.sql`, not run on the live database). Working choices in it: genre, type and length can change at any time, and named story methods wait for the guide, because their terms have to be checked against the source books first. See `native/README.md`. The second is in: **Story board, timeline and character bible** (`story_board`, columns and switch in `migrations/0014_story_board.sql`, off). It uses the same beats: a row for each story, a parked row, a timeline with open time shown, an order for what we see and one for what happened, and a page for each character. The third is in: **Script beside its beats** (`beat_script`, a column and switch in `migrations/0015_beat_script.sql`, off; it needs `story_dept` and `story_plan`, and works best with `story_board`). A line in the script can say which beat starts there, so moving a beat, here or on the board, moves its pages, and each new join is marked until someone has read across it. The fourth is in: **Director's vision book** (`vision_book`, two tables and a switch in `migrations/0016_vision_book.sql`, off; it needs only `story_dept`). Reference pictures are kept small in the database for now, up to 60 in a book, because the app has no file store yet; when it gets one, only `worker/src/modules/vision.js` changes. Suggested LUTs wait for the color stage and the guide. The fifth is in: **A dashboard for each person** (`my_dashboard`, one switch in `migrations/0017_my_dashboard.sql`, off; it keeps nothing of its own and reads what the other modules hold, so it needs no table). It is the whole app's switch, not a project's, so it isn't in a project's list. Super Admin has come into the app with it. The sixth is in: **Dates board** (`dates_board`, a table and a switch in `migrations/0018_dates_board.sql`, off). It is part of this app and stays apart from ClockBlockers. Dates another module already holds are read from there, never copied; reminders show on the dashboard only, because the app's email is off. The seventh is in: **Activity log for every studio and account** (`activity_log`, a small table for what each Super Admin has seen, three indexes and a switch in `migrations/0019_activity_log.sql`, off). It reads the log the app already keeps, and it is the whole app's switch, not a project's. Account deletion entries appear in it once the store branch is merged. Notices show on the dashboard only. None of these seven migrations has been run on the live database. Still to come for the editor, each with its own switch: seeing words appear as others type, reading aloud, and feedback-only access. The production binder (number 30, migration 0020, switched off) packs a project into a ZIP of folders; its Google Drive copy waits for number 29.
