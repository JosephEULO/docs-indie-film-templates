# Modular Architecture and Extensibility Standard (MAES)

2026-12-06 | ChatGPT | GPT-6.2 | MAES-001 | v2.0.0 template

Mandatory for participating projects and agents. Read with AGENTS.md; existing safety, branch and approval requirements remain binding.

## 1. Architecture
Design for cohesive, loosely coupled modules with explicit responsibilities, boundaries, public contracts, dependencies, data ownership, access rules, tests, and appropriate error handling/logging. Encapsulate business logic; do not mistake separate folders for modularity. Choose the simplest architecture appropriate to the project. A modular monolith is valid; microservices, separate repositories, and separate databases are not mandatory.

## 2. Interfaces and shared services
Communicate through documented public interfaces; do not import private implementation details or write directly to another module's owned data except through approved contracts. Avoid circular dependencies, duplicated business rules, unnecessary coupling, hardcoded secrets/configuration and unnecessary provider lock-in. Use shared authentication, authorization, identity/membership, storage, configuration, notification, logging and design services where appropriate; enforce authorization at protected operations and preserve data isolation. Use adapters for replaceable external providers where justified. Do not expose secrets in documentation.

## 3. Extensibility
Make modules independently maintainable and testable, with replacement, feature toggles, provider substitution, reuse and eventual service extraction where practical. Document tradeoffs; do not require speculative abstractions or independent deployments. Feature toggles must not bypass access control and must handle dependent features safely.

## 4. Before implementation
Inspect the actual code and MODULE-REGISTRY.md. Identify affected modules, existing functionality to reuse, public interfaces, dependency and data changes, security and migration risks, rollback approach, regression tests and documentation changes. Record the assessment in BUILD-PLAN.md. Obtain owner approval for significant architectural changes, including new cross-module contracts with material compatibility impact, data ownership changes and destructive refactors. Apply proportionate review to small fixes; record why a requirement is not applicable.

## 5. Registry and architecture documentation
Maintain MODULE-REGISTRY.md with stable IDs, responsibilities, source paths, owners, public interfaces, dependencies, data ownership, status, tests and known limitations. Populate from inspected code; label proposed or unknown modules rather than inventing implementation facts. Update ARCHITECTURE.md for architectural decisions and integration contracts. Keep the registry consistent with code and record changes in build log and handoff.

## 6. Verification
Verify affected module behavior, interface compatibility, dependency boundaries (including cycles), authorization/data isolation where applicable, and regressions. Use automated architecture checks in project CI where practical; otherwise document manual evidence and limitations. Record exact commands, outcomes and reviewed commit in VERIFICATION-LOG.md. Failed checks reopen work. Missing checks must not be claimed as passed. Independent review and owner-approved merge remain required under AGENTS.md.

## 7. Existing applications and exceptions
Baseline existing architecture and record gaps with prioritized tasks. Adopt incrementally; do not rewrite or move unrelated code to achieve compliance. New or changed code must not introduce avoidable violations. Exceptions require documented rationale, risk, scope, owner approval and review/expiry date or remediation task. Record exceptions in ARCHITECTURE.md and link them from relevant tasks. Existing known debt is not automatically an approved exception.

## 8. Continuity
Preserve architectural decisions and project-specific records across agents, providers and protocol upgrades. Do not silently replace approved contracts or architecture. Keep documentation current at each meaningful checkpoint.
