# Build plan template
Created/updated: 2026-12-05 | ChatGPT | GPT-6.2 | initial draft

Status: Pending / In Progress / Completed / Verified / Blocked / Reopened.

## Phase 1 — Foundation
- P1-001: [scope, dependencies, acceptance criteria, owner, status]
## Phase 2 — Core features
- P2-001: [scope, dependencies, acceptance criteria, owner, status]
## Phase 3 — Integration and QA
- P3-001: [scope, dependencies, acceptance criteria, owner, status]
## Phase 4 — Release and maintenance
- P4-001: [scope, dependencies, acceptance criteria, owner, status]

## Revision history
- [timestamp | platform | agent | task | change | reason]

## Architectural impact assessment (per task)
Last revision: 2026-12-06 | ChatGPT | GPT-6.2 | MAES-001 | v2.0.0 template
- Task / affected module IDs / existing functionality to reuse: [actual]
- Interfaces, dependencies, ownership and security changes: [actual or N/A with reason]
- Regression, migration and rollback risks: [actual]
- Tests, documentation and registry updates: [planned]
- Significant change / owner approval reference: [actual or N/A]
- MAES acceptance criteria and exceptions: [specific and testable]

## Operating instructions
Read before selecting work. Add or revise tasks only within approved scope; update at every checkpoint, verification failure and merge. Preserve revision history.
Each task needs unique ID, objective, dependencies, owner, branch, acceptance criteria, test plan, status, evidence links and next action. Pending means unstarted; In Progress means assigned work underway; Completed means builder criteria satisfied; Verified means independent evidence passes; Blocked means a prerequisite is unavailable; Reopened means prior completion failed. Record merge separately; verification does not authorize merge.
Example (illustrative): P2-004 | searchable directory | depends P1-001 | acceptance: filter returns matching records | Pending | owner unassigned.

## Task AGR-001 — Updated agreements (2026-12-23T12:26:28-05:00)
- AGR-001: add the December 23, 2026 versions of the two agreements as PDFs. Files: `IFC Actor's Bill of Rights Agreement 12_23_2026.pdf`, `IFC Sweat Equity Agreement -12_23_2026.pdf`. Owner: Claude Code (cloud). Branch: agent/claude-code/agr-001-updated-agreements. Status: In Progress (pull request open; merge needs the owner's approval).
- Acceptance: each PDF carries the owner's updated wording in full, keeps the April 8, 2025 layout, blanks and file naming, and holds no drafting notes. The April 8, 2025 PDFs stay in place unchanged.
- Test plan: compare the PDF text word by word with the owner's updated text and with the April 8, 2025 PDFs; look at every rendered page; second agent review of the exact commit.
- Architectural impact: none. Documents only; no modules, interfaces, dependencies or data change. Rollback: remove the two new files.
- Scope change (2026-12-23T16:52:09-05:00, owner's word): the crew agreement is now titled Collaborators Bill of Rights Agreement, file `IFC Collaborators Bill of Rights Agreement 12_23_2026.pdf` (replaces the file name `IFC Sweat Equity Agreement -12_23_2026.pdf` above), and the actor deal memo's signature line names the Actor's Bill of Rights Agreement. Acceptance: these names change and no other wording does.
- Status (2026-12-23T17:35:02-05:00): Completed. Merge approved by the owner, pull request #2.

## Task STUDIO-RN-001 — Studio app in React Native (2026-12-28T08:55:46-05:00)
- Scope, status by module, what it waits on and test evidence are kept in one place: `production-app/BUILD-PLAN.md`. Owner: Claude Code (cloud). Branch: claude/react-native-app. Status: In Progress (built and switched off; going live and independent review are open).

## Task DUET-SYNC-210: bring this app and its records up to protocol v2.1.0 (2026-12-28T09:52:00-05:00)
- Objective: main's v2.1.0 files on claude/react-native-app, records filled in from the code, open work written down. Owner: Claude Duet. Branch: claude/react-native-app. Depends on ROLL-210 (merged). Status: Completed by the builder, pending independent verification.
- Acceptance: PROTOCOL-VERSION reads 2.1.0; every earlier log entry is still there word for word; ARCHITECTURE.md and MODULE-REGISTRY.md describe the real app; no application code, migration or setting changes; no secret or personal detail; a draft pull request to main, not merged; the live branch and live version unchanged.
- Test plan: compare each record with both parents of the merge; `git diff` limited to record files; secret scan; read the pushed commit back; read the live version before and after.
- Architectural impact: none. Documents only. Rollback: revert the commits.
- Correction to STUDIO-RN-001 above: it had no entry in this log at its start (2026-12-27); its day by day record is `production-app/BUILD-LOG.md`.
