# Handoff template
Created/updated: 2026-12-05 | ChatGPT | GPT-6.2 | initial draft

Current branch/commit or PR: [actual]
Active task and owner: [actual]
Last checkpoint: [actual]
Completed/unverified work: [actual]
Open errors/blockers: [actual]
Next authorized task: [actual]
Environment and test instructions: [actual]

## Revision history
- [timestamp | platform | agent | summary]

## Modular architecture handoff
Template revision: 2026-12-06 | ChatGPT | GPT-6.2 | MAES-001 | v2.0.0 template
Affected module IDs and registry status: [actual]
Interface/dependency/data changes and approvals: [actual]
Architecture verification completed/pending: [evidence]
Open architecture debt, exceptions and next steps: [actual]

## Operating instructions
Read before resuming work; update at each checkpoint, interruption and ownership transfer. Keep current summary accurate and append dated revision history. Record exact remote branch and last confirmed commit/PR, active task, owner, completed versus unverified work, dirty local state if known, blockers, dependencies, setup/test commands, next authorized action and approval needed. Never include secrets. Receiving agent verifies remote state and obtains authorized ownership before editing.
Example (illustrative): P2-004 | branch [actual] | tests pending | next agent must run integration tests; do not merge.

## Protocol installation 2026-12-16T11:32:33-05:00
- [2026-12-16T11:32:33-05:00 | Claude Code (cloud) | Claude | model not recorded | PROTOCOL-INSTALL-001 | Done] Seeded DEV AI Master Protocol v2.0.0 records from JosephEULO/dev-ai-master-protocol@8de6737848197aa4c1cbb7e9d2f377f2cecdb181, master-only sections removed. Added: AGENTS.md MODULAR-ARCHITECTURE-STANDARD.md ARCHITECTURE.md MODULE-REGISTRY.md BUILD-PLAN.md BUILD-LOG.md ERROR-LOG.md VERIFICATION-LOG.md HANDOFF.md CHANGELOG.md PARKING-LOT.md FEATURE-WISHLIST.md PROTOCOL-VERSION. Preserved unchanged: none. Documentation only; no application code changed; no build or tests run (none apply to this change). Branch agent/claude-code/protocol-v2-install from main@d48016912010df9fdbe48920510d032449942e31. Next: populate ARCHITECTURE.md, MODULE-REGISTRY.md and BUILD-PLAN.md from the actual code; independent review; owner merge approval.

## AGR-001 2026-12-23T12:26:28-05:00
- [2026-12-23T12:26:28-05:00 | Claude Code (cloud) | Claude | model not recorded | AGR-001 | In Progress] Two updated agreement PDFs on agent/claude-code/agr-001-updated-agreements, pull request open. Completed: files and text checks. Pending: owner merge approval. Next authorized action: none beyond review; do not merge without the owner's word.
- [2026-12-23T16:52:09-05:00 | Claude Code (cloud) | Claude | model not recorded | AGR-001 | In Progress] Names fixed at the owner's word; the crew file is now `IFC Collaborators Bill of Rights Agreement 12_23_2026.pdf`. Pending: second agent review of the new commit, owner merge approval.
- [2026-12-23T17:35:02-05:00 | Claude Code (cloud) | Claude | model not recorded | AGR-001 | Completed] Merge of pull request #2 approved by the owner. No open work on AGR-001 after the merge.

## STUDIO-RN-001 2026-12-28T08:55:46-05:00
- [2026-12-28T08:55:46-05:00 | Claude Code (cloud) | Claude | model not recorded | STUDIO-RN-001 | In Progress] Studio app in React Native on branch claude/react-native-app, last confirmed commit before this one 7c074c6, no pull request. Built as far as it can go, all switched off, not live. Read `production-app/BUILD-PLAN.md` first. Pushing to claude/project-thread-wbji4d rebuilds the live app: don't, without the owner's yes. claude/project-thread-7c9k01 is on hold by the owner. Tests: `node --test test/*.test.mjs` in `production-app`. Next authorized action: none beyond review; every go-live step, database change and switch needs the owner's own yes.

- 2026-12-28T09:20:54-05:00 | Codex desktop | OpenAI Codex | ROLL-210 | Follow the 2.1.0 pin in ARCHITECTURE.md. Verify exact PR head and merged tree before marking installed. Earlier project tasks remain open as recorded.

## DUET-SYNC-210 2026-12-28T09:52:00-05:00
- [2026-12-28T09:52:00-05:00 | Claude Duet (cloud) | Claude | model not recorded | DUET-SYNC-210 | Completed] Branch claude/react-native-app now carries protocol v2.1.0. A draft pull request to main follows; don't merge it without the owner's word. Merging would not deploy anything. Active task: STUDIO-RN-001, owner Claude Duet. Not verified: the full test run on this machine, any real phone or tablet, an independent review of the app. Waiting on the owner: his sign-in test on the live site; going live with What You Got and with the new app; turning modules on; the sender for email and texting; a Google app; film storage and a Vimeo app; the lawyer's items. On hold by the owner: claude/project-thread-7c9k01 (December agreements in the app); its merge would go to the live branch, so it has no pull request. Fully contained in this branch, nothing outstanding: claude/workflow-build-story-department-1liwgi, claude/studio-app-store-readiness-mdg8a9, claude/studio-access-lock-mwbm1u. Do not push to claude/project-thread-wbji4d: it rebuilds the live app. Next authorized action: independent review.

- [2026-12-28T10:06:26-05:00 | Claude Duet (cloud) | Claude | model not recorded | DUET-SYNC-210 | Completed] After the independent review of 2cf242a (pass for scope, preservation and safety, with small record errors): the errors are corrected on this branch. Open pull requests: #4 (this branch to main, draft), #5 (the two guides to main), #6 (the review's own log entries into this branch). None is to be merged without the owner's word. If #6 is merged, add the closing line for ERR-STU-005. Next authorized action: a second look at the corrections.

- [2026-12-28T11:03:27-05:00 | Claude Duet (cloud) | Claude | model not recorded | DUET-SYNC-210 | Completed] Pull request #6 is merged into this branch (dc5b9efb03ef6e55aa8f6427a1ece0b5b0d09b45) and ERR-STU-005 is closed. Still open: #4 (this branch to main, draft) and #5 (the two guides to main). Neither is to be merged without the owner's word. The app's own code hasn't had an independent review, and 41 of 43 test files weren't run, because their packages aren't installed. Do not push to claude/project-thread-wbji4d: it rebuilds the live app. Next authorized action: none until the owner decides.

- [2026-12-28T11:32:23-05:00 | Claude Duet (cloud) | Claude | model not recorded | DUET-TEST-001 | Completed] All 43 test files pass, 501 of 501 checks, 37 of the files on Miniflare, after a fix to one faulty test (ERR-STU-006). This replaces "41 of 43 test files weren't run" in the entry above. What the tests don't show: the signed-in screens in a real browser; any real phone, tablet or folding phone; Cloudflare itself; migrations 0011 to 0036 on a copy of the live database with its data (they run on an empty one); real AI, YouTube, Vimeo, email, texting, DocuSign or time stamp services, which are all pretend in the tests. The app's code still hasn't had an independent review. Open: ERR-STU-001, 002, 003, 004, 007 and 008. To run the tests: `npm ci` in `production-app` and in `production-app/native`, then `npm test` in `production-app`, about three minutes. Pull requests #4 and #5 wait for the owner's own yes. Next authorized action: none until the owner decides.
