# Current status (live app)
Created/updated: 2026-12-29 | Claude Duet | Anthropic cloud session | ROLL-300 | seeded from the v3.0.0 template

This file says what is actually running in the live app right now. Unlike the logs, it is **replaced in place**: keep only the current state, under about 100 lines. The history of how it got there stays in BUILD-LOG.md and CHANGELOG.md.

Last checked: not yet checked. Seeded 2026-12-29 by Claude Duet during the protocol 3.0.0 upgrade; no live app was observed, so every entry below is still a blank placeholder. The next agent that can see the live app fills this in.

## Live app
- Status: Not yet checked [Live / Staging only / Not deployed / Down]
- Where it runs: [host, environment and public URL, or "none"]
- Deployed version: [release, tag or exact commit SHA, and when it was deployed]

## Turned on right now
| Module or feature | State (on / off / level) | Where it is set | Checked |
|---|---|---|---|
| [module ID or feature] | [on] | [switch, flag or setting name, never its secret value] | [timestamp, observed or "reported"] |

## Connected services
- [service, what it is used for, connected / not connected]

## Known problems right now
- [problem, since when, ERROR-LOG.md reference, or "none known"]

## Not yet live
- [merged but not deployed, or built but switched off]

## Operating instructions
Read at session start, after HANDOFF.md. Update this file in the same pull request as any change that alters the live app: a deployment, a rollback, a module switch or setting change, a connected or disconnected service, or an outage. Also update it whenever you look at the live app and find it differs from this file. Write only what you saw yourself, and mark anything you did not see as "reported" with who reported it. If you could not check the live app, say so in "Last checked" and leave the old entries, marked unverified. Never put secrets, API keys, tokens, signed URLs, personal data or member data here. A project with no running app keeps the file with Status: Not deployed.
Example (illustrative): Status: Live | Deployed version: v1.4.0 at abc1234 on 2026-12-20 | Module ifc-chat: on, set by the `chat_enabled` switch, observed 2026-12-29T09:00-05:00.
