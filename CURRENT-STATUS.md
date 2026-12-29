# Current status: the live studio app
Created: 2026-12-28 | Claude Duet | cloud session | DUET-STATUS-300 | from the DEV Master Protocol 3.0.0 template

This file says what is actually running in the live app right now. Unlike the logs, it is **replaced in place**: keep only the current state, under about 100 lines. The history of how it got there stays in BUILD-LOG.md and CHANGELOG.md.

It covers the live web app only. The React Native version on branch `claude/react-native-app` is not live. The agreements in this repository are documents, not part of the running app.

Last checked: 2026-12-28T22:14-05:00 | Claude Duet (cloud) | Claude | opened the live address and its public settings answer in a browser, and read the hosting records at Cloudflare. Nobody signed in, and the database was not read.

## Live app
- Status: Live. The sign-in page opens (seen 2026-12-28T22:14-05:00).
- Where it runs: Cloudflare Workers, Worker `ifc-production`, production, https://studio.theindiefilmcollective.org
- Deployed version: Worker version 15 (`9dcede13-ea3c-42d5-bbcd-b2cf3884e95c`), serving all traffic since 2026-12-27T11:52:35-05:00.
- Built from: commit `87c8065077c35287e9377b70f4daef9417e76e32` on branch `claude/project-thread-wbji4d`, folder `production-app`. The hosting build record names this commit.
- That branch is the only one that deploys. Any push to it rebuilds the live app. `main` does not deploy and does not hold the app's code.

## Turned on right now
| Module or feature | State (on / off / level) | Where it is set | Checked |
|---|---|---|---|
| Invite only (`invite_only`): who can start a studio | on | Super Admin, Module switches | 2026-12-28T22:14-05:00, observed in the app's public settings and on the sign-in page |
| Paid access for non-members (`paid_access`) | off | Super Admin, Module switches | 2026-12-28T22:14-05:00, observed in the app's public settings |
| Sending email (`email`) | not working: no email key is set. The switch itself is not confirmed | Super Admin, Module switches, plus a hosting secret | 2026-12-28T22:14-05:00, observed in the app's public settings and the hosting settings |
| Sign-in codes shown on screen (a test setting) | off | hosting setting | 2026-12-28T22:14-05:00, observed in the app's public settings |
| Daily reminder run | scheduled for 14:00 UTC every day. What it does on a given day is not confirmed | hosting schedule | 2026-12-28T22:14-05:00, observed at the host |
| Pages along the bottom, Story Department, Story guide (`pages`, `story_dept`, `story_guide`) | reported off, not confirmed | Super Admin, Module switches | reported by `production-app/BUILD-PLAN.md` at 87c8065 |
| Every other module: studios, cast and crew, script and breakdown, shot list, call sheets and their add-ons, agreements, Chain of Title, rates, timecards, expenses, budget report, script editor, production business setup, and the rest of the switch list | not confirmed | Super Admin, Module switches | not checked: the switches are in the live database, and reading it needs the owner's yes. Signing in as Super Admin shows them too |

## Connected services
- Cloudflare D1, the app's own database `ifc-production`: connected (observed in the hosting settings; the app's answers come from it).
- The collective's sign-in service, https://api.theindiefilmcollective.org: set as the sign-in address and answering (observed). A full sign-in was not tried, so Google, Facebook and emailed codes are not confirmed.
- Email (Brevo): not connected. No key is set (observed).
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
