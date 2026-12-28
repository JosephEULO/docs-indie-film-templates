# Architecture template
Created/updated: 2026-12-05 | ChatGPT | GPT-6.2 | initial draft

Project: [name]
Stack, modules, data model, authentication, integrations, deployment, environments, security, build/test commands: [inspect and document]

## Decisions and revisions
- [timestamp | platform | agent | decision | rationale]

## Modular architecture (MAES)
Last revision: 2026-12-06 | ChatGPT | GPT-6.2 | MAES-001 | v2.0.0 template
- Architecture style and rationale: [actual]
- Module boundaries and dependency direction: [link MODULE-REGISTRY.md]
- Public interfaces, integration contracts and data ownership: [actual]
- Shared services, provider adapters, security boundaries and feature flags: [actual or N/A]
- Architecture checks and known debt: [evidence, prioritized tasks]
- Approved exceptions: [scope, rationale, risk, owner approval reference, review date/remediation task]

## Operating instructions
Read before every task; update when verified architecture changes or new evidence corrects it. Inspect manifests, configuration and source; distinguish observed facts from proposed designs. Never record secret values.
## Required sections
- Purpose, scope, owner, repository and protocol source version/commit.
- Stack and versions; entry points and directory map; module boundaries and data flows.
- Data stores, schema and migrations; authentication and authorization; privacy and security boundaries.
- External integrations, environment variable names (not values), environments, hosting and deployment dependencies.
- Actual setup/build/lint/test commands, CI and operational constraints; evidence paths and unresolved questions.
Append dated decision records with alternatives, rationale, impact and owner approval where required.
Example (illustrative): Database: unknown pending manifest inspection; proposed migration requires owner approval.

- 2026-12-28T09:20:54-05:00 | Codex desktop | OpenAI Codex | ROLL-210 | DEV protocol 2.1.0 from owner-controlled private protocol source, revision bf2063cf2c9f9dda3e1016834d2cbff44211990f. Authorized agents read six procedures, six checklists and four forms at this pin via authenticated Git. No runtime architecture changes.

## Studio production app (inspected 2026-12-28)
- [2026-12-28T09:52:00-05:00 | Claude Duet (cloud) | Claude | model not recorded | DUET-SYNC-210 | Completed] Written from the code at 7ea29dd05d05ffd8e9f13f909002da2bd56f9d5d on claude/react-native-app and from the hosting settings, read only. The template above is kept as it was. Protocol: v2.1.0, pin bf2063cf2c9f9dda3e1016834d2cbff44211990f, merged in from main 1c6b7fe.
- Purpose and owner: a production workflow app for indie film collective members, from first idea to the archive copy. Owner: Joseph Eulo. Folder `production-app` of this repository.
- Style: one server (a Cloudflare Worker, plain JavaScript modules, no framework) with one file per feature, and two front ends that call it. Modules: MODULE-REGISTRY.md.
- Stack: Cloudflare Worker and D1 (SQLite) for the server; React 18 and Vite for the live web version (`web`); React Native 0.88 and Expo 58 for the new app (`native`: iPhone, Android and web). Exact versions are in each package-lock.json.
- Entry points: `worker/src/index.js` (all /api and /f routes, the daily run at 14:00 UTC and a run every 10 minutes), `web`, `native/index.js`.
- Data: D1 database "ifc-production". Migrations 0001 to 0036 in `migrations`: 0001 to 0010 are run on the live database, 0011 to 0036 are not.
- Sign-in: through the collective's own sign-in service, no passwords in the app. Who may see what is decided on the server in `worker/src/access.js`: studio members see their own studio, Super Admins see all.
- Switches: every feature is a module with an on and off switch for the whole app (table app_modules) and per project (project_modules). New ones start off.
- Outside services: the community sign-in service (live). Email and texting (off, need a provider). Claude, Gemini or OpenAI on each person's own key, the hospital finder, Bitcoin time stamps, YouTube and Vimeo (built, off, only tried with stand-ins).
- Settings by name only: APP_URL, COMMUNITY_API_URL, COMMUNITY_SITE_URL, MAIL_FROM, MAIL_FROM_NAME are in `wrangler.toml`. Keys are typed in by the owner in the hosting dashboard and are never in this repository.
- Going live: Cloudflare builds and deploys from ONE branch, claude/project-thread-wbji4d. A push there changes the live app. Pushes to any other branch, main included, don't deploy. Steps: `production-app/DEPLOY.md`.
- Commands, in `production-app`: `npm ci`, `npm run build`, `npm test`. In `production-app/native`: `npm ci`, `npm run web`, `npm run build:web`.
- Screen sizes: one layout function, `native/src/lib/layout.js`, for phones, both halves and the open screen of the iPhone Duo and Samsung Fold, tablets and desktop. Looked at in a browser at those sizes, never on a real device.
- Limits known: ERR-STU-001 to ERR-STU-004 in ERROR-LOG.md.
