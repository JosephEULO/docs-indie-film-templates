# Deleting an account (server part)

Saved, switched off, not live. The screens are built with the React Native app; this is what they call.

## How it works

1. A person asks inside the app. They see what goes, what stays and why, and the date.
2. Everything is held until that date: 30 days to start with. They can keep signing in, and take it back any time before the date.
3. Super Admins are told, and can approve the request. There is no refuse, because Apple's and Google's pages give no room for one.
4. On the date the account is erased, approved or not. The person gets a last email where email is on, and can check a receipt without signing in.

Super Admins see the count of requests in the app. Where email is on they also get one when someone asks, two reminders in the last week, and one when it finished without an approval.

The activity log keeps that an account or a studio was deleted, when, and who approved it. It keeps no name, email or title of what went.

## What a screen calls

| Call | Who | What |
|---|---|---|
| `GET /api/config` | anyone | `accountDelete`: show the button or not |
| `GET /api/me/deletion` | signed in | `days`, `erased`, `kept`, `studios` (with who takes each one over), `request`, `collectiveAccount`, `blocked` |
| `POST /api/me/deletion` | signed in | `{ "confirm": true, "studios": { "<studio id>": "<teammate id>" } }`. Answers with the date and a `receipt`, shown once |
| `DELETE /api/me/deletion` | signed in | Take it back, any time before the date |
| `GET /api/deletion-receipt/:receipt` | anyone with the receipt | `waiting`, `done` or `cancelled`, and the dates |
| `GET /api/admin/deletions` | Super Admin | `waiting`, `done`, `days` |
| `POST /api/admin/deletions/:id/approve` | Super Admin | `{ "confirm": true, "studios": {...} }` |
| `PUT /api/admin/deletions/days` | Super Admin | `{ "days": 30 }`, 0 to 90. Requests already made keep their date |

`GET /api/me` gives Super Admins `deletionsWaiting`, the count of requests to approve.

Google also wants a web address where someone can ask without the phone app. The web app calls the same addresses.

## Studios they own

- Nobody else uses it: it is erased with everything in it.
- It has a team: it goes to the teammate they pick, or else the longest-standing producer.
- No team, but someone else joined or signed there: it stays, without an owner, where Super Admins can reach it.

## Not covered yet

- Names typed by hand on another production's call sheets and reports are not searched for.
- An archive copy of every project is planned. Nothing makes one yet. Once it exists, the list of what stays has to name it.

## Going live, each step on Joey's yes

1. The code. Safe without the tables: nothing shows and nothing is erased.
2. `migrations/0011_account_deletion.sql`: two tables and one switch, off. No existing row changes.
3. The switch `account_delete`, once the screens are in.

A Collective member's own Collective account is separate and has its own deletion on the community site.

Pages read Dec 27, 2026: [Apple](https://developer.apple.com/support/offering-account-deletion-in-your-app/), [Google](https://support.google.com/googleplay/android-developer/answer/13327111), [Google user data policy](https://support.google.com/googleplay/android-developer/answer/10144311), [GDPR article 12](https://gdpr-info.eu/art-12-gdpr/), [California](https://oag.ca.gov/privacy/ccpa).
