# Error log template (append only)
Created/updated: 2026-12-05 | ChatGPT | GPT-6.2 | initial draft

- [timestamp | platform | agent | error ID | task ID] Severity; affected files; reproduction; expected/actual behavior; evidence; status; proposed fix.
- [timestamp | platform | agent | error ID] Resolution; regression tests; independent verification; remaining risks.

## Operating instructions
Read open defects before work; append on discovery, attempted fix, regression or resolution. Assign stable error ID and linked task; record severity, environment, affected files, reproduction, expected/actual result, sanitized evidence, impact, owner and next action. Keep unresolved defects visible. Append resolution with fix reference, regression evidence and independent verification; never erase original failure.
Example (illustrative): ERR-004 | P2-004 | high | search returns unauthorized records | open | block release pending access-control fix.
