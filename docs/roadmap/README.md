# NOVA — Roadmap Steps

This folder holds the implementation step history. The durable product
contract lives in `../game/` and `../adr/`; steps record what was done,
why, and what was measured.

## Naming

```text
docs/roadmap/Step000-baseline-audit.md
docs/roadmap/Step001-<short-name>.md
```

Three digits, zero-padded, chronological. Never reuse a number.

## Step report format

Every step follows the evidence-driven workflow:

```text
AUDIT
→ OBSERVATIONS
→ DECISION
→ IMPLEMENTATION
→ VALIDATION
→ RESULT
```

## Rules

- One step = one coherent scope. No unrelated cleanup inside a step.
- Audit-only steps touch no `src/` code.
- Product decisions that change the contract update `../game/` or
  `../adr/` in the same step and say so explicitly.
- Validation claims must cite commands actually executed.
- Current step: **Step110 (the bench counts the residence ladder instead of the population, 2026-11-25)**, committed locally and unpushed, like Steps 106–109. Its finding is that the last rung is reached by no posture at all, so the next decision is the owner's: what a rung should cost and pay. Since Step101 every step has its own report here (`StepNNN-*.md`) and a one-row summary in `../STATE.md`; this line is the pointer, `STATE.md` is the state. Steps 001–006 describe the pre-reset repository; this repository was rebuilt from their contracts (see Step007).
- Missing reports: Step044, Step045, Step047, Step049 and Step051 were not preserved. Steps 045, 047 and 049 are referenced by the Phase 10 plan; the gap is recorded rather than reconstructed.
