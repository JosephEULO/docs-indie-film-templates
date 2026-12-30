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

## Task DUET-STATUS-300: CURRENT-STATUS.md for the live app (2026-12-28T22:14:42-05:00)
- Goal: say what is really running in the live studio app, as DEV Master Protocol 3.0.0 asks. Files: CURRENT-STATUS.md (new), BUILD-LOG.md, BUILD-PLAN.md, HANDOFF.md, CHANGELOG.md. Owner: Claude Duet (cloud). Branch: claude/project-thread-mq6p9z. Status: In Progress.
- Acceptance: every line was seen at its source with a time, or is marked not confirmed or reported; no secrets and no personal details, because this repository is public.
- Test plan: read the live app and the hosting records, scan the changes for secrets and personal details, read the commit back from GitHub.
- Architectural impact: none. Documents only; no modules, interfaces, dependencies, data, security or migration change. Rollback: remove the new file.
- Status (2026-12-28T22:16:01-05:00): built, pull request to main open, waiting for review and the owner. It goes in after pull request #7, which adds the same file as an empty form.
- Status (2026-12-30T15:04:39-05:00): the status file was updated after the 2026-12-30 deployment. Still waiting for #7, a review and the owner.
