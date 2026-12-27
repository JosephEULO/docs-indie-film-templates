# Reporting, blocking and accepting the terms (server part)

Saved, two switches off, not live. The screens are built with the React Native app; this is what they call.

| Call | Who | What |
|---|---|---|
| `GET /api/config` | anyone | `safety`: show Report and Block or not |
| `POST /api/reports` | signed in | `{ "kind": "comment", "id": 12, "reason": "harassment", "note": "" }`. Kinds: comment, person, studio, project, story. Reasons: harassment, hate, sexual, child_safety, violence, private_info, stolen_work, spam, other |
| `GET /api/admin/reports` | Super Admin | Open reports first, a child's safety on top |
| `POST /api/admin/reports/:id/close` | Super Admin | `{ "outcome": "removed" }`, or `warned`, or `nothing_wrong`. "Removed" takes a reported comment away |
| `GET /api/me/blocks` | signed in | Who they blocked |
| `PUT` or `DELETE /api/me/blocks/:userId` | signed in | Block or unblock someone they share a production with |
| `GET /api/me/terms` | signed in | The version in force, its links, and `acceptedAt`. `terms` is null when there is nothing to accept |
| `POST /api/me/terms` | signed in | `{ "accept": true, "version": "2027-01-15" }` |
| `POST /api/admin/terms` | Super Admin | Publish a version: its date, a link to the terms, a link to the privacy policy |

`GET /api/me` gives Super Admins `reportsOpen`, the count of open reports.

- A blocked person's comments come back with `hidden: true` and no words. They can't add the person who blocked them to a studio or a project, and they aren't told why.
- With `terms` on and a version published, a change answers `terms_needed` until the person accepts. Reading, signing out, reporting, blocking and deleting the account always work.

## Not covered yet

- Hiding work other than comments from someone who blocked its author.
- A filter for words or pictures before they are posted.
- Suspending an account.

## Going live, each step on Joey's yes

1. The code. Safe without the tables.
2. `migrations/0012_safety.sql`: four tables and two switches, off. No existing row changes.
3. The switches `safety` and `terms`, once the screens are in and the terms are ready.
