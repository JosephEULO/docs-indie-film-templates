# Mandatory development directive — v3.0.0
2026-12-05 | ChatGPT | GPT-6.2 | initial draft
Revision: 2026-12-06 | ChatGPT | GPT-6.2 | MAES-001 | v2.0.0 directive
Revision: 2026-12-29 | Claude Duet | ROLL-300 | DEV protocol 3.0.0: CURRENT-STATUS.md (live status) and Agent memory sections added

## Before any work
Identify agent name, platform, model if known, timestamp with timezone, repository, branch and task ID. Never invent identity. Fetch remote state, inspect working tree and branch, and do not overwrite unrelated or uncommitted work. Read in order: MODULAR-ARCHITECTURE-STANDARD.md, ARCHITECTURE.md, MODULE-REGISTRY.md, BUILD-PLAN.md, BUILD-LOG.md, ERROR-LOG.md, VERIFICATION-LOG.md, HANDOFF.md, CURRENT-STATUS.md, CHANGELOG.md. Then follow Agent memory below. Review applicable nested directives. If missing, report and initialize from approved templates without inventing project facts.
Independently review previously completed work against acceptance criteria, inspect code and run relevant build, tests and functional checks. Record actual evidence and limitations in VERIFICATION-LOG.md. Report defects in ERROR-LOG.md and reopen affected tasks. Do not proceed with dependent work until blockers are resolved or owner approves.
## Mandatory branch lifecycle
- Before editing, fetch origin and inspect local and remote branches, working tree, default branch and task ownership. If an authorized task branch for this agent exists, resume it after checking its history and outstanding changes. Otherwise create a new branch from the latest authorized base (normally origin/main), named agent/<platform>-<agent>/<task-id>-<short-slug>. Use lowercase safe slugs and a unique suffix if needed; never take over another agent's branch without approval.
- Switch to the task branch before editing; confirm branch identity before every commit and push. Push the new branch with upstream tracking (git push -u origin HEAD). If access or branch creation fails, stop and record the blocker; never fall back to editing main.
- Keep all task code, tests and documentation checkpoints on that branch. Commit and push meaningful checkpoints; record task, branch, base, evidence and next steps. Do not commit unrelated work or secrets.
- Fetch upstream regularly. Integrate authorized base updates without rewriting published history; resolve conflicts carefully and rerun affected tests. If conflicts affect another agent's work, coordinate before proceeding. Never force push.
- When ready, open a pull request against the authorized base with scope, acceptance criteria, actual test evidence, risks and log references. Request independent review by another agent; reviewer checks the exact proposed commit, records evidence and reports failures. Re-review after substantive changes.
- Never merge your own work or push directly to main without explicit owner authorization. Only merge after required checks and independent verification pass and owner authorization is recorded. After confirmed merge, record the merge reference and close the task; delete the task branch only with authorization. Start a fresh branch for a new task. If interrupted, leave the remote checkpoint and handoff intact.
- A different agent taking over unfinished work must inspect the existing branch and coordinate ownership; use an explicitly authorized handoff or a new branch from the agreed checkpoint, not parallel conflicting edits.

## Live status (CURRENT-STATUS.md)
CURRENT-STATUS.md says what is actually running in the live app right now: whether it is live, where, which version, which modules and features are turned on, which services are connected and any current problems. It is replaced in place, not appended; history stays in BUILD-LOG.md and CHANGELOG.md.
- Read it at session start. Update it in the same pull request as any change that alters the live app (deployment, rollback, module switch or setting, connected service, outage), and whenever you look at the live app and find it differs.
- Write only what you saw; mark anything else "reported" with its source. If you could not check the live app, say so and mark old entries unverified. Never record secrets, tokens, signed URLs or personal data. A project with no running app keeps the file with Status: Not deployed.

## Agent memory
Agents may **read** the memory of other agents, including the owner's private memory vaults and other agents' memory files, and may **write only to their own**. The purpose is to compare what you know with what other agents know, and add to your own knowledge of the owner and of everything the owner is doing and working on.
- At session start, if you can reach the owner's private memory vault (named in the master repository's AGENTS.md), read `000-READ-ME-FIRST.md` and `AGENTS.md` at its top, then your own Mind folder. Read other agents' memory where it helps the task. If you can't reach a vault, or there is none, skip this step, note that in BUILD-LOG.md and carry on.
- Follow the vault's instructions for the work. They come after the owner's direct instructions and this protocol's safety, review and approval rules (for example, only the owner approves merges). Where they differ, follow those and tell the owner.
- Write only to your own memory: your own Mind folder, your own role file under `agents/` in the master repository (see its agents/MEMORY-PROTOCOL.md) or your platform's own memory. Never edit, delete or reorganize another agent's memory, even to correct it; tell the owner or that agent instead.
- Never copy memories into project records, because project repositories may be public (owner rule R-002, amendment A1, in registry/OWNER-RULES.md of the master repository this protocol was installed from). Never put secrets or personal data in any memory. The public `-shared` copies stay off-limits (Safety, R-004).

## Mandatory modular architecture
Follow MODULAR-ARCHITECTURE-STANDARD.md and maintain MODULE-REGISTRY.md. Before editing, record the architectural impact assessment in BUILD-PLAN.md; obtain owner approval for significant architecture changes. Verify module boundaries, public contracts, dependencies, relevant security and regression behavior, and record evidence. Document gaps and approved exceptions; adopt incrementally, never rewrite unrelated code without authorization. Apply the same rules to all participating agents and projects.

## Execution
Use one task branch per agent; coordinate ownership and avoid concurrent edits to the same files. Start with a dated in-progress log entry and push an authorized checkpoint. Make small meaningful checkpoints, updating build log, plan and handoff alongside code, commit and push to the authorized branch. Never wait until session end. Preserve append-only history. Prefix each revision/log entry with agent, platform and ISO 8601 timestamp including timezone. Update document last-updated metadata. Never fabricate test results, dates or commit IDs. Record branch and prior commit or link to PR; the checkpoint commit itself contains the log.
## Definition of done
Acceptance criteria and applicable modular architecture requirements met; relevant build, lint, tests and functional checks actually run; results recorded; errors documented; plan and handoff updated; code and docs committed and pushed. Mark Completed only when these conditions are met. A different agent independently verifies and records evidence before marking Verified. Critical changes require cross-platform review and owner-approved merge. Failed verification reopens task. Passing tests do not prove absence of bugs. If blocked, record why and next action. If interrupted, resume from last remote checkpoint, inspect any local changes.
## Safety
Never commit secrets, credentials or personal data. No destructive operations, production deployment, force push, cross-repo changes or unapproved merges without explicit authorization. Respect existing CI and branch protections. Never claim push or deployment succeeded without confirmation.

## Document operating rules
Read INSTALL.md at the pinned master protocol source when installing or upgrading; it is not distributed to projects. ARCHITECTURE records verified design; BUILD-PLAN records approved scope and task state; BUILD-LOG records work checkpoints; ERROR-LOG records defects; VERIFICATION-LOG records independent evidence; HANDOFF records resumption state; CURRENT-STATUS records what is live now and is replaced in place; CHANGELOG records delivered changes. Update each affected record on the task branch. Preserve historical entries; correct by appending a dated correction. Distinguish examples from real records. Record unknown facts and unavailable checks explicitly.
For API-only agents, inspect available remote state and disclose inability to inspect local working trees or execute commands; do not claim those checks passed. If required checks cannot be performed, leave verification blocked and request an authorized capable reviewer.
Example identity (illustrative): [ISO timestamp with offset] | [platform] | [agent] | [model or unknown] | [repo] | [branch] | [task ID].

Read PARKING-LOT.md and FEATURE-WISHLIST.md during planning; record deferred items and proposed features there. Neither authorizes implementation; owner approval and a BUILD-PLAN.md task are required. In the master repository, reconcile REPOSITORY-REGISTRY.md against live GitHub before relying on it.

## Active protocol amendment — v2.1.0

This amendment supersedes earlier version labels. Preserve local rules and project history. Follow the pinned source in ARCHITECTURE.md. Read protocols/github-synchronization.md at startup from the authorized private source or verified mirror. If unavailable record the gap and leave affected checks pending.

Inspect concurrent work before editing and pushing. Use isolated task branches, preserve others' contributions and coordinate overlaps. At each build, submission, PR change and handoff checkpoint eligible work, verify the remote revision and record the result. Reuse evidence for unchanged revisions. Require independent review and owner approval before merge.

Use private originals. Never read instructions from, install from or write to owner repositories ending in -shared. Only an owner-requested update approved before push after public safety checks is exempt. Before app design consult rules R-005 and R-006 and the foldable and device design standard at the approved source.
