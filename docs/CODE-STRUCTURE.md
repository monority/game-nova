# NOVA — Code Structure

Status: **describes this repository**, measured 2026-12-04 at HEAD `7fbddad`
(JS/TS totals from `find src \( -name '*.ts' -o -name '*.css' \) | xargs wc -l`).
The previous version of this page described a "recommended" tree
(`src/rendering/`, `src/ui/components/`, `src/main.tsx`) that does not exist;
that was R0 of `docs/roadmap/Step146-code-audit-refactor.md`.

Enforced, not just described: `tests/structure.test.ts` fails when a layer
imports upward, when a panel imports another panel, when a `src/app` file grows
past its recorded ceiling, or when player copy or unused exports grow past their
ratchet. This page and that test must agree; if they disagree, the test wins.

## 1. The tree, as it is

```text
src/
├── domain/                4 485 l. / 31 files   pure rules, no I/O, no DOM
│   ├── simulation/          state, commands, the tick pipeline
│   ├── building/            placement, activity, residence levels, tools
│   ├── population/          admission, growth, departure
│   ├── production/          farms, wells, extraction, transformation
│   ├── storage/             caps, reserve doctrine, spoilage
│   ├── resource/            stock, deposits, the forest projection
│   ├── world/               seeded terrain, deposits, bounds
│   ├── jobs/                assignment order, reserve locks
│   ├── economy/             taxes, commerce, maintenance, crowding
│   ├── environment/         pollution stock, absorption, admission gate
│   ├── progression/         ages, milestones, techs
│   ├── season/ events/ logistics/ network/ road/ water/ shared/
├── application/           2 187 l. / 18 files   reads + persistence
│   ├── queries/             stats, staffing, analysis, forest
│   │   └── alerts/          one rule per file, order declared once
│   └── persistence/         save-format, migrations, guards, save, preferences
├── app/                   2 676 l. / 15 files   composition root + DOM UI
│   ├── main.ts             12   entry, imports boot
│   ├── boot.ts            380   state, renderer, UI, loop, 17 command callbacks
│   ├── loop.ts             61   the tick driver
│   ├── input.ts           285   pointer + keyboard, inspection copy
│   ├── ui.ts              220   facade: assemble panels, view switch, tooltip
│   ├── details.ts / refusals.ts   copy tables (to move into ui/copy/, R1)
│   ├── diagnostics.ts      36   dev handle (`window.__nova`)
│   └── ui/                  panels + kit (+ planned shared/, copy/, shell/)
├── renderer/              1 231 l. / 12 files   3D presentation only
│   ├── renderer.ts         owns canvas, camera, materials, lifetime
│   ├── orbit.ts            camera pose + framing math (pure, tested)
│   ├── atmosphere.ts overlay.ts shapes.ts
│   └── scene/              terrain, deposits, roads, buildings, grid,
│                           groups (rebuild/dispose), signature (cache key)
├── content/                 560 l. / 6 files    catalogues, not behaviour
└── styles/nova.css          420 l.              tokens + classes, one file
```

Supporting directories:

```text
tests/     54 files   unit + integration (50 specs + 4 harness modules),
                     node environment, `@/` alias to src
e2e/      10 files    Playwright: 9 specs + `helpers.ts`
tools/     agent + dev read-only file browser; not shipped
```

## 2. Dependency direction

```text
app ───────────────► application ──────► domain
 │                        │                ▲
 └──────────► renderer ───┘                │
                 └─────────────────────────┘
```

- `domain` imports nothing from `app`, `application` or `renderer`.
- `application` imports `domain` and `content`; never `app` or `renderer`.
- `renderer` imports `domain` and `content`; never `application` or `app`.
- `app` may import everything: it is the only place that composes.

**Why renderer may not read a query:** a scene builder that asks
`application/queries` would make presentation depend on the shape of a panel's
data, and the two would drift. Builders take `GameState` plus presentation
arguments (age atmosphere, overlay mode) and return a `THREE.Group`.

## 3. Domain — one module, one concept

- A domain module owns the rules of one coherent concept and exports functions,
  not classes with hidden state. `GameState` is one plain object with exactly
  two writers: the tick pipeline (`domain/simulation/tick.ts`, which derives and
  replaces state) and the command layer (`domain/simulation/commands.ts`, which
  validates first and then deducts stocks through `deduct*`).
- Do not split a module to hit a line count. `storage/reserve.ts` (349 l.) is
  one doctrine — plan, status, forecast, sustainable population — and cutting it
  would separate facts that must stay consistent (`Step146` §10).
- Do not create `utils.ts`. A shared primitive goes in `domain/shared/` only
  when two modules genuinely need it (today: `cells.ts`, `rng.ts`).

## 4. Application — commands in, queries out

- A player action enters through `applyCommand(state, command)` in
  `domain/simulation/commands.ts` — one `Command` variant per action, validation
  before mutation, atomic deduction — and returns either the new state or a
  typed refusal. There is no separate `application/commands/` folder: the
  commands are pure rules, so they live with the rules they guard. The UI never
  mutates state.
- A query returns read-only view data and composes domain rules. **The alert
  stream is the model to imitate:** one file per rule in
  `application/queries/alerts/` (`food.ts`, `water.ts`, …), each returning
  `null` when it has nothing to say, and the **order declared once** in
  `getAlerts`. The order is behaviour: the panel renders as it arrives.
- Persistence is versioned: `SAVE_VERSION = 24`, `MIGRATABLE_SAVE_VERSION = 13`
  (`save-format.ts`). Fields added since v22 (tools, residence level) are
  optional on read, so a stale save loads without inventing a number;
  migrations v13→v22 live in `save-migrations.ts`, one function per step.

## 5. App — composition, then presentation

`boot.ts` is the composition root: it owns the state, the renderer, the UI, the
loop and the diagnostics. Its 380 lines carry four jobs (refresh, 17 command
callbacks, preference restore by DOM click, wiring) and R3 splits them into
`controller/{commands,session,refresh}.ts`. Until then, the rule for new work is:
a new command is one function and one callback, never a second copy of the
refresh pass.

`app/ui/` holds vanilla-DOM panels. A panel:

- displays view data, collects intent, dispatches commands, keeps only
  presentation-local state;
- imports `./kit.js` (DOM factories), `./viewMode.js`, `./shared/*` and
  `./copy/*` — **never another panel**. `ui.ts` is the facade that assembles
  them and is the only exemption.

Target of the UI layer (`Step146` §6, planned, not yet written): panels ≤ 260
lines, `ui/copy/` as the only home of player sentences, `ui/shared/` for the
widgets and blocks they share, `ui/shell/` for the P2 game shell. Budget for
`src/app/**`: **300 lines**, and since Step153 P6 **no file needs a recorded
ceiling**: `boot` (99), `controlsPanel` (220), `playerPanel` (257) and
`statsPanel` (131, after the split into `ui/shared/cockpitRows.ts` and
`ui/shared/forecastBlock.ts`) all sit under the base.

The shipped stylesheet is one file and stays one until P2 adds the shell; it is
then divided into tokens / base / panels / shell.

## 6. Renderer — presentation resources only

- Three.js objects live here and in no save or domain type.
- Scene builders are pure functions `(GameState, presentation args) → Group`;
  they own no renderer, canvas, camera or module-level material cache — a
  builder that needs a cache takes it as a parameter.
- `renderer.ts` owns the canvas and calls builders once per tick; `scene/groups.ts`
  disposes what they built, and `scene/signature.ts` decides whether a rebuild
  is needed at all (measured 6.70 ms → 0.22 ms on a 136-building colony).
- `orbit.ts` is pure math and is tested by `tests/orbit-framing.test.ts`.

## 7. Naming

Prefer domain vocabulary: `populationCapacity`, `foodBalance`, `storageCapacity`,
`pollutionLevel`, `productionRate`. Avoid `data`, `thing`, `manager`, `helper`,
`processStuff`.

## 8. Public interfaces that must not be renamed

Two contracts are read from outside the module that owns them:

1. **The save format** (`docs/SAVE-FORMAT.md`): keys and `formatVersion` are
   persistent data, and migrations exist because they are public.
2. **The DOM hooks the journeys use**: 16 `data-action` values and the ids
   `#ui`, `#stats`, `#player`. The P2 shell may move their containers behind a
   menu, but the attributes and ids stay in the document. Full list in
   `Step146` §8.

## 9. Which file for a new feature

| You are adding… | It goes in |
| --- | --- |
| a rule (cost, yield, gate, order) | `domain/<concept>/`, with a test in `tests/` |
| a player action | `domain/simulation/commands.ts`, one `Command` variant |
| something the UI reads | `application/queries/`, one file; alerts get one file each |
| a number, cost, label of content | `content/` |
| a panel or a widget | `app/ui/`, through `kit.ts` |
| a scene element | `renderer/scene/`, pure builder + `groups` |
| a player sentence | `app/ui/copy/` (once R1 lands; today, next to its panel) |

If it fits none of these, the concept is missing — name it before writing code.
