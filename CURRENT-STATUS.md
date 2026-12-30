# Current status: the live studio app
Created: 2026-12-28 | Claude Duet | cloud session | DUET-STATUS-300 | from the DEV Master Protocol 3.0.0 template

This file says what is actually running in the live app right now. Unlike the logs, it is **replaced in place**: keep only the current state, under about 100 lines. The history of how it got there stays in BUILD-LOG.md and CHANGELOG.md.

It covers the live web app only. The React Native version on branch `claude/react-native-app` is not live. The agreements in this repository are documents, not part of the running app.

Last checked: 2026-12-30T15:04-05:00 | Claude Duet (cloud) | Claude | after today's deployment: opened the live address and its public settings answer in a browser and read the hosting records. The module switches were not read again, so they are as read in the live database on 2026-12-28 at 22:18, with the owner's yes. Nothing in the database was read or changed today, and nobody signed in.

## Live app
- Status: Live. The sign-in page opens (seen 2026-12-30T15:04-05:00, after the deployment).
- Where it runs: Cloudflare Workers, Worker `ifc-production`, production, https://studio.theindiefilmcollective.org
- Deployed version: Worker version 16 (`bf215830-dddf-465d-8850-4cbad0cc67bc`), serving all traffic since 2026-12-30T15:02:40-05:00 (observed). It was made from the hosting dashboard, by the owner (reported by the coordinating session), and added two secret settings for a Google connection.
- The version before it: 15 (`9dcede13-ea3c-42d5-bbcd-b2cf3884e95c`), live from 2026-12-27T11:52:35-05:00. Both versions have the same server code fingerprint, so the server code did not change (observed). The page files were not compared.
- Built from: commit `87c8065077c35287e9377b70f4daef9417e76e32` on branch `claude/project-thread-wbji4d`, folder `production-app`. The hosting build record names this commit for version 15; version 16 was not a new build. The branch is still at this commit (observed 2026-12-30).
- That branch is the only one that deploys. Any push to it rebuilds the live app. `main` does not deploy and does not hold the app's code.

## Turned on right now
The switches below are in the live database and are set in Super Admin, Module switches. 16 of 35 are on. All were observed in one read at 2026-12-28T22:18:34-05:00, and "22:14" and "22:18" in the table mean that evening. On means the switch is on. It does not mean the screens were tried, and a project can switch a module off for itself.

| Module or feature | State (on / off / level) | Where it is set | Checked |
|---|---|---|---|
| Studios and studio dashboard (`core`) | on | module switch | 22:18, observed |
| Cast and crew, with onboarding (`cast`) | on | module switch | 22:18, observed |
| Script and breakdown (`script`) | on | module switch | 22:18, observed |
| Shot list (`shots`) | on | module switch | 22:18, observed |
| Call sheets (`calls`) | on | module switch | 22:18, observed |
| Call sheet add-ons: confirmations and resend (`cs_confirm`), production report (`cs_report`), weather, sun times and map (`cs_weather`), studio templates (`cs_templates`) | on, all four | module switches, last changed 2026-12-04 | 22:18, observed |
| Script editor (`editor`) | on | module switch, last changed 2026-12-04 | 22:18, observed |
| Chain of Title (`cot`) | on | module switch, last changed 2026-12-04 | 22:18, observed |
| Deal memo rates (`rates`), timecards (`timecards`), expenses and petty cash (`expenses`), live budget report (`budget_report`) | on, all four | module switches, last changed 2026-12-04 | 22:18, observed |
| Invite only: who can start a studio (`invite_only`) | on | module switch | 22:18, observed; seen again on the sign-in page and in the public settings on 2026-12-30 at 15:04 |
| Email (`email`), paid access (`paid_access`), DocuSign (`docusign`), work copy and credit addendum (`crew_addendum`) | off, all four | module switches | 22:18, observed; paid access off again in the public settings on 2026-12-30 at 15:04 |
| Agreements and releases (`agreements`), post and deliverables (`post`), call times by text message (`cs_sms`) | off, all three | module switches | 22:18, observed |
| Pages along the bottom (`pages`), Story Department (`story_dept`), story guide (`story_guide`), production business setup (`biz_setup`) | off, all four | module switches | 22:18, observed |
| What You Got (`studio_list`) | off. The switch exists, but the live code has no such module | module switch | 22:18, observed |
| Storyboards (`story`), locations (`locations`), schedule (`schedule`), daily production report (`dpr`), budget (`budget`), gear (`gear`), AI assist (`ai`) | off, all seven | module switches | 22:18, observed |
| Sign-in codes shown on screen (a test setting) | off | hosting setting | 2026-12-30 at 15:04, observed in the app's public settings |
| Daily reminder run | scheduled for 14:00 UTC every day. What it does on a given day is not confirmed | hosting schedule | 22:14, observed at the host |

## Connected services
- Cloudflare D1, the app's own database `ifc-production`: connected (observed in the hosting settings; the app's answers come from it).
- The collective's sign-in service, https://api.theindiefilmcollective.org: set as the sign-in address and answering (observed). A full sign-in was not tried, so Google, Facebook and emailed codes are not confirmed.
- Google, for YouTube: keys only, not in use. The owner's client ID and client secret were added to the hosting settings on 2026-12-30 (names observed, values never read). The live code has nothing that uses them, so no feature changed.
- Email (Brevo): not connected. No key is set and the switch is off (observed).
- Text messages: not connected. No key is set (observed).
- DocuSign: not connected. No key is set (observed).
- File storage, film storage and AI services: not connected. None is attached to the Worker (observed).

## Known problems right now
- No errors in the hosting record: 13 requests and 0 errors from 2026-12-22 to 2026-12-28 (observed). Traffic is very low, so this says little.
- Email is not connected, so a person who is not a collective member can't receive a sign-in code.
- The `production-app/DEPLOY.md` and `production-app/BUILD-PLAN.md` on the live branch are behind the live app. They say sign-in uses the staging service and that Invite only is not live. The live app uses https://api.theindiefilmcollective.org and has Invite only on (observed). Correcting them means a push to the live branch, which rebuilds the app, so it waits for the owner.
- The "Workers Builds: ifc-production" check shows red on every branch but the live one. It is a hosting setting and the live app is not affected. Reference: ERR-STU-001 in ERROR-LOG.md on `claude/react-native-app`.
- The screens after sign-in were not looked at, so nothing is confirmed about them.
- This is a public file. Problems that should not be described in public are kept in the owner's private records.

## Not yet live
- The React Native version of the app and its new modules: branch `claude/react-native-app`, draft pull request #4, not merged and not deployed.
- The December 2026 agreements inside the app: branch `claude/project-thread-7c9k01`, no pull request, on hold.
- Two guides, file specs and project banking: branch `claude/project-thread-qw66at`, pull request #5, not merged. Documents only.

## Operating instructions
Read at session start, after HANDOFF.md. Update this file in the same pull request as any change that alters the live app: a deployment, a rollback, a module switch or setting change, a connected or disconnected service, or an outage. Also update it whenever you look at the live app and find it differs from this file. Write only what you saw yourself, and mark anything you did not see as "reported" with who reported it. If you could not check the live app, say so in "Last checked" and leave the old entries, marked unverified. Never put secrets, API keys, tokens, signed URLs, personal data or member data here. A project with no running app keeps the file with Status: Not deployed.
