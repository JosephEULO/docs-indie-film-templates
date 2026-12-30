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

- 2026-12-28T09:20:54-05:00 | Codex desktop | OpenAI Codex | ROLL-210 | Follow the 2.1.0 pin in ARCHITECTURE.md. Verify exact PR head and merged tree before marking installed. Earlier project tasks remain open as recorded.

## DUET-STATUS-300 2026-12-28T22:16:01-05:00
- [2026-12-28T22:16:01-05:00 | Claude Duet (cloud) | Claude | model not recorded | DUET-STATUS-300 | Handoff] CURRENT-STATUS.md now says what is live in the studio app, on branch claude/project-thread-mq6p9z, from main 1c6b7fe. Merging it deploys nothing. Order: pull request #7 (protocol 3.0.0, owner ROLL-300) first; then merge main into this branch, keep both sets of log lines and keep the filled-in CURRENT-STATUS.md. Do not edit #7. Still to fill in: the module switches and the screens after sign-in, by the owner or by an agent he lets read the live switches. After any deployment, rollback, switch or service change, update CURRENT-STATUS.md. Do not push to claude/project-thread-wbji4d without the owner: it rebuilds the live app. Open and not part of this: #4 (draft) and #5. Independent review of this change: not done yet.
- [2026-12-28T22:18:55-05:00 | Claude Duet (cloud) | Claude | model not recorded | DUET-STATUS-300 | Handoff] The module switches are now in CURRENT-STATUS.md, so "Still to fill in" above is down to the screens after sign-in. The yes covered one read only: another look at the live database needs a new yes from the owner. The order is unchanged: #7 first, then this branch.
- [2026-12-30T15:04:39-05:00 | Claude Duet (cloud) | Claude | model not recorded | DUET-STATUS-300 | Handoff] CURRENT-STATUS.md now covers the 2026-12-30 deployment (version 16, two Google settings added, server code unchanged). Way back if it is ever needed: version 15, with the owner's yes. The order is unchanged: #7 first, then this branch. Still open: independent review, and the screens after sign-in.
