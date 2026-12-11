import { describe, expect, it } from "vitest";
import { applyCommand } from "@/domain/simulation/commands.js";
import { canAdvanceAge, evaluateMilestones, techLevel } from "@/domain/progression/progression.js";
import { TECH_DEFINITIONS } from "@/content/techs.js";
import { stepTicks } from "@/domain/simulation/tick.js";
import { parseSave, serialize } from "@/application/persistence/save.js";
import { waterServed } from "@/domain/water/water.js";
import { waterProductionPerTick } from "@/domain/production/production.js";
import { WATER_PRESSURE_GRAVE_THRESHOLD } from "@/domain/water/water.js";
import { mustOk } from "./helpers.js";
import { housingOf } from "@/domain/building/residence.js";
import {
  ADAPTIVE_TUNING,
  BENCH_MAPS,
  BEST_MEASURED_TUNING,
  BUILD_ORDERS,
  LAYERED_TUNING,
  layeredOrder,
  playGame,
  SELFPLAY_CONFIG,
  SELFPLAY_TICK_BUDGET,
  SHIPPED_BENCH_CONFIG,
  SHIPPED_TUNING,
  urgencyOrder,
  type GovernorTuning,
} from "./selfplay.governor.js";
import { scoreGame } from "./selfplay.objectives.js";

/**
 * Self-play verifier: gate assertions over the shared governor
 * (tests/selfplay.governor.ts) — see that module for the doctrine.
 */

describe("self-play verifier", () => {
  it("plays the full MVP loop to Age 2 with no intervention", () => {
    const { state, phases, traj } = playGame();
    for (const p of ["pop12", "ready", "age2", "save-mid"]) {
      expect(phases.some((x) => x.startsWith(p + "@")), "phase missing: " + p + " (reached: " + phases.join(", ") + ")").toBe(true);
    }
    expect(state.age).toBe(2);
    // Step167 P4: the Age-2 door is two rows (50 people, the 85 % band held
    // for 60 ticks), not the four D2-board rows of Step154. Step179 L5 adds
    // the technology row — three rows, the governor researched on the way.
    expect(evaluateMilestones(state, 2).length).toBe(3);
    const restored = parseSave(serialize(state));
    expect(restored).toEqual(state);
    console.log("selfplay phases: " + phases.join(", "));
    console.log("selfplay trajectory:\n" + traj.join("\n"));
  }, 180000);

  it("recovers from a money-zero crisis without injection", () => {
    // crisis lands mid-game (treasury 0 + food 8: the established Step009
    // scenario, no injection after setup); the run continues full-budget.
    const { state, phases } = playGame({ crisisAt: 300, stopEarly: false });
    expect(state.population).toBeGreaterThanOrEqual(10);
    expect(state.resources.money).toBeGreaterThanOrEqual(200);
    expect(phases.some((x) => x.startsWith("age2@"))).toBe(true);
    console.log("crisis phases: " + phases.join(", "));
  }, 180000);

  it("sustains growth beyond pop 12 with water holding (Step022)", () => {
    // Regression: growth follows housing construction; staffed well
    // capacity (wells ratio + cropRotation slack + mothball cycling)
    // keeps water in surplus. Fails if admission water-locks.
    const { state, phases } = playGame({ stopEarly: false, housingCap: 24 });
    expect(state.population).toBeGreaterThanOrEqual(20);
    expect(state.resources.water).toBeGreaterThan(0);
    expect(phases.some((x) => x.startsWith("pop12@"))).toBe(true);
    const restored = parseSave(serialize(state));
    expect(restored).toEqual(state);
    console.log("sustained phases: " + phases.join(", "));
  }, 180000);

  it("self-play with controlled events on still completes the MVP loop (Step047 guard)", () => {
    // The events garde-fou: frequent recurrence must not turn any viable
    // line non-viable (the Step001 trap precedent). Same phase gates as
    // the main run; events demonstrably fired; state stays lossless.
    const { state, phases } = playGame({ stopEarly: false, events: "frequent" });
    expect(state.eventsDrawn).toBeGreaterThanOrEqual(2);
    expect(state.population).toBeGreaterThan(0);
    for (const p of ["pop12", "ready", "age2"]) {
      expect(phases.some((x) => x.startsWith(p + "@")), "phase missing: " + p + " (reached: " + phases.join(", ") + ")").toBe(true);
    }
    expect(state.age).toBe(2);
    const restored = parseSave(serialize(state));
    expect(restored).toEqual(state);
    console.log("events-on phases: " + phases.join(", "));
  }, 240000);

  it("tuned events never collapse the robustness seed (Step049 guard)", () => {
    // Step048 finding: the harvest EXPIRY wiped a pop-24 colony on this
    // seed (frequent, pre-P1). P1 taper + P2 half floor + P3 interval
    // floor must keep the line viable — population only drops through
    // starvation (one colonist per unfed tick since Step055 option B), so
    // min pop >= the D2 founding 10 proves no famine ever fired.
    const config = { ...SELFPLAY_CONFIG, seed: "measure-2" };
    let minPop = Infinity;
    const { state, phases } = playGame({
      stopEarly: false,
      housingCap: 14,
      growthCap: 24,
      events: "frequent",
      onTick: (s) => { minPop = Math.min(minPop, s.population); },
      config,
    });
    expect(state.eventsDrawn).toBeGreaterThanOrEqual(2);
    expect(minPop, "famine dip detected").toBeGreaterThanOrEqual(10);
    expect(state.population).toBeGreaterThanOrEqual(20);
    expect(state.resources.money).toBeGreaterThan(0);
    expect(phases.some((x) => x.startsWith("age2@")), "phases: " + phases.join(", ")).toBe(true);
    const restored = parseSave(serialize(state));
    expect(restored).toEqual(state);
    console.log("measure-2 tuned phases: " + phases.join(", "));
  }, 240000);

  it("keeps the wells running when the granary is short (Step084)", () => {
    // The food triage used to rest wells too, to free workers for the farms,
    // and it was harmless while a dry cistern only paused admission. Steps
    // 078-082 priced it (pressure, crisis bills, departures), so the same rule
    // was measured starving the colony: at t=1500 food 80 against a floor of
    // pop 53 x 2 = 106 rested all 29 wells, water production fell to 0,
    // pressure reached 100 and 53 colonists went unserved. The governor's
    // growing line must now end served at its ceiling instead — 86/86 with
    // production 86 and pressure 0 (2026-11-17). Asserted from the water law
    // itself, not from a rest flag, so any way of cutting the supply fails it.
    // Step167-bis re-dated the ceiling: the park gate no longer fires early on
    // this board, so the air stays clean enough for the door of admission to
    // stay open. Step167-ter (hutte 8, ferme 12) re-dated it again: the line
    // now tops out at 70 served colonists on this window, one hut feeding two
    // houses exactly, which is where the governor stops asking for land.
    // 2026-12-09 (Step169) : la jauge de satisfaction remplace le couperet
    // hydrique et la famine instantanée ; la ligne monte donc bien plus haut
    // dans la même fenêtre (340 bouches au lieu de 70). Le fait mesuré reste
    // le même : aucun colon ne meurt de soif, et chaque bouche est servie.
    // 2026-12-10 (Step175, le feu prend la moitié de la pile) : l'hiver coûte
    // désormais réellement du bois sur cette ligne, donc la croissance avance
    // d'un cran de plus avant de se figer — 350 bouches au lieu de 340. Le fait
    // mesuré ne change pas : chaque bouche est servie, aucune ne meurt de soif.
    const { state } = playGame({ stopEarly: false, housingCap: 240, growthCap: 340 });
    const production = waterProductionPerTick(state);
    // 2026-12-10 (Step176, coffre à bois par maison) : le bois rentré en
    // automne est verrouillé dans les coffres jusqu'à l'hiver, donc la chaîne
    // dispose de moins de bois au moment où elle paie les planches ; la même
    // fenêtre finit à 345 bouches au lieu de 350. Le fait mesuré ne change
    // pas : chaque bouche est servie, aucune ne meurt de soif.
    expect(state.population).toBe(345);
    expect(waterServed(state.resources.water, production, state.population)).toBe(state.population);
    expect(state.waterPressure).toBeLessThan(WATER_PRESSURE_GRAVE_THRESHOLD);
  }, 240000);

  it("reaches Age 3 with a prosperous endgame (Step035)", () => {
    // Phased run: proven early path reaches Age 2, then growth opens to
    // cap 24. Directed tail (Step024 precedent) researches the two Age-2
    // techs once affordable, then advances through both gates with player
    // commands only.
    const { state, phases } = playGame({ stopEarly: false, housingCap: 14, growthCap: 24 });
    expect(phases.some((x) => x.startsWith("age2@")), "no age 2: " + phases.join(", ")).toBe(true);
    // Step071: the automated player now researches as it can afford to, so
    // these two may already be in hand by the time the run gets here.
    // Step072: and the treasury is flat once the people cost something, so the
    // directed tail waits for the money it needs, the way a player would,
    // instead of assuming a pile that no longer exists.
    for (const techId of ["irrigation", "deepMining"]) {
      if (state.researchedTechs.includes(techId)) continue;
      for (let i = 0; i < 400 && state.resources.money < 160; i++) stepTicks(state, 1);
      mustOk(applyCommand(state, { kind: "researchTech", techId }));
    }
    const age2 = evaluateMilestones(state, 2);
    // `every` is vacuously true on an empty list: pin the Age-2 rows
    // (50 people, the 85 % band held 60 ticks — Step167 P4 — and the two
    // technologies of Step179 L5) before asking if all are met.
    expect(age2).toHaveLength(3);
    expect(age2.every((m) => m.done), "age-2 incomplete: " + JSON.stringify(age2)).toBe(true);
    mustOk(applyCommand(state, { kind: "advanceAge" }));
    expect(state.age).toBe(3);
    const age3 = evaluateMilestones(state, 3);
    // Step070 dropped the three-workshop gate: with farms and wells staffed
    // first, a workshop only opens when there are workers to spare.
    expect(age3.length).toBe(4);
    expect(age3.every((m) => m.done), "age-3 incomplete: " + JSON.stringify(age3)).toBe(true);
    // Step153: Age 3 is the last age with content. Completing its milestones
    // no longer unlocks an Age 4 with nothing in it; the command refuses with
    // its own reason.
    expect(canAdvanceAge(state)).toBe(false);
    expect(applyCommand(state, { kind: "advanceAge" })).toEqual({
      ok: false,
      reason: "maxAgeReached",
    });
    const restored = parseSave(serialize(state));
    expect(restored).toEqual(state);
    console.log("age3 phases: " + phases.join(", "));
  }, 240000);

  it("sleeps more per house as the age rises, without being asked (Step167 P2)", () => {
    // Step106 used to guard the PURCHASED rung (a governor policy paid stone for
    // it). Step167 P2 removed the purchase: the beds follow the age, so the
    // claim to keep is structural and needs no policy — a colony that reaches a
    // later age sleeps more per house, and a house never comes back down.
    const { state } = playGame({
      stopEarly: false,
      housingCap: 240,
      growthCap: 86,
      tickBudget: 1500,
    });
    const houses = Object.values(state.buildings).filter((b) => b.type === "residence");
    const operational = houses.filter((h) => h.status === "operational");
    expect(operational.length).toBeGreaterThan(0);
    // The old ladder gave one bed per house at level 1; every house here sleeps
    // at least four, and the whole colony sleeps more than its footprint.
    expect(Math.min(...operational.map((h) => h.level))).toBeGreaterThanOrEqual(1);
    expect(state.population).toBeGreaterThan(operational.length);
    for (const house of operational) {
      expect(housingOf(house)).toBeGreaterThanOrEqual(4);
    }
    const restored = parseSave(serialize(state));
    expect(restored).toEqual(state);
  }, 240000);

  it("prices the wood-chain wake against the shipped player (Step107, re-read Step154)", () => {
    // Step107 wrote the goals down as data (tests/selfplay.objectives.ts) so a
    // posture can be ranked instead of argued about in two comments. This guard
    // keeps the ranking honest on the one posture the Step106 report named as
    // the blocker: the shipped player rests its wood chain and never wakes it,
    // so an Age-3 run ends with no tools and a half-idle industry. The managed
    // player wakes the workshops when the chain is short of wood, planks or
    // tools, and was measured marking higher — on the same seed, same map, same
    // budget. Step116 re-read that measurement and found the margin was 0.006 on
    // a line that lied; see the assertions below.
    // 2 400 ticks and the opportunist age advance: the posture only separates
    // once a growing colony's cistern drops back to `water < pop` (measured: at
    // 1 200-1 800 ticks both players still mark 0.804, the shipped band waking
    // the workshops because the stock is comfortable). Tools need Age 3.
    const mark = (tuning: typeof SHIPPED_TUNING) =>
      scoreGame(
        playGame({
          stopEarly: false,
          housingCap: 24,
          growthCap: 24,
          tickBudget: 2400,
          tuning,
        }).markState,
      );
    const shipped = mark({ ...SHIPPED_TUNING, advance: "opportunist" });
    const managed = mark({ ...SHIPPED_TUNING, workshops: "managed", advance: "opportunist" });
    // The weights are a declaration, not an accident: they add up to one mark.
    expect(managed.rows.reduce((sum, row) => sum + row.weight, 0)).toBeCloseTo(1, 6);
    // Step116 changed what this guard can claim. It used to assert
    // `managed.total > shipped.total`, and that passed by 0.006 — measured with
    // an `industry` row that paid 6/6 for buildings that were merely ACTIVE, and
    // on a state sampled the tick the tool bill had just been charged. With the
    // row on staffed postes and the mark read before the bill, the same two
    // players read 0.738 (managed) against 0.750 (shipped): the wrap no longer
    // wins the mark, it wins the chain and PAYS for it in the cistern. So the
    // guard asserts the trade itself, which is what the posture is:
    // tools 30 against 24 held, and drink 1.17 against 2.75 ticks — a workshop
    // that runs is water the colony does not store. Both lines are printed, so
    // the next reader sees the price and not just the win.
    const row = (score: typeof shipped, id: string) =>
      score.rows.find((r) => r.id === id)?.value ?? 0;
    console.log(
      `managed ${managed.total.toFixed(3)} (tools ${row(managed, "tools")}, drink ${row(managed, "drink").toFixed(2)})` +
        ` vs shipped ${shipped.total.toFixed(3)} (tools ${row(shipped, "tools")}, drink ${row(shipped, "drink").toFixed(2)})`,
    );
    // Step150 (2026-12-04, farm yield 2 -> 3) re-measured the same two players:
    // managed 0.699 (tools 23, drink 0.83) against shipped 0.756 (tools 24,
    // drink 4.42). The trade the posture IS survives on the cistern — a running
    // workshop is water the colony does not store — but the win Step116 had
    // recorded is gone and slightly reversed: the harder-working farm hands the
    // shipped line the surplus the wake used to buy. The guard pins the trade,
    // and the tool parity it was never really about.
    //
    // 2026-12-05 (porte de pierre et prix d'âge 2 de `tradeRoutes`) : remesuré
    // après que l'âge 1 demande 14 habitants, 24 bâtiments, 100 nourritures et
    // deux techs. La posture qui garde la chaîne éveillée ne gagne plus le
    // mark : 0.648 contre 0.694 pour le joueur livré, et elle est dominée sur
    // les deux lignes qui la décrivaient — 19 outils contre 29, et 1.08 tick
    // d'eau contre 3.21. La garde pin donc la comparaison telle qu'elle est
    // mesurée, avec les deux totaux, pour que le jour où le réveil paye se
    // voie au lieu de se deviner.
    // 2026-12-08 (Step167-bis) : les rendements de pierre (ferme 10, puits 10)
    // et la conservation à 0,2 %/tick ont de nouveau inversé la comparaison —
    // cette fois en faveur du réveil : 0.860 (12 outils) contre 0.830 (4).
    // Le fait à garder est celui qui décrit la posture : un atelier qui tourne
    // produit les outils que le joueur livré n'a pas, et la réserve d'eau ne
    // départage plus rien (0.00 tick des deux côtés sur ce plateau).
    // 2026-12-08, mesure finale : le réveil garde l'avantage (0.585 contre
    // 0.577) et le paie en eau (1.30 tick contre 1.13) ; aucun des deux ne
    // produit d'outil dans cette fenêtre (0 contre 0).
    // 2026-12-08 (Step167-ter, hutte 8 / ferme 12) : la comparaison se
    // retourne encore — le joueur livré marque 0.639 contre 0.609 pour le
    // réveil, qui paie son eau plus cher (3.11 ticks de réserve contre 2.69).
    // Aucun des deux ne produit d'outil dans cette fenêtre. La garde pin la
    // mesure, pas le souhait : le jour où le réveil repaie, cela se verra ici.
    // 2026-12-09 (Step169, jauge de satisfaction et camp gratuit) : la
    // comparaison se retourne une fois de plus — le réveil marque 0.630 contre
    // 0.620 pour le joueur livré, et paie sa chaîne en eau (2.55 ticks contre
    // 3.38). Aucun des deux ne produit d'outil dans cette fenêtre.
    // 2026-12-10 (Step175) : le feu d'hiver prend la moitié de la pile, donc la
    // chaîne réveillée ne dispose plus du bois qu'elle convertissait. La
    // comparaison se retournait : réveil 0.566 contre 0.598 pour le joueur livré.
    //
    // 2026-12-10 (Step176, coffre par maison) : elle se retourne ENCORE une
    // fois — le réveil marque 0.630 contre 0.595, et il paie sa chaîne en eau
    // (3.72 ticks contre 1.30). Le bois qui restait dans la pile commune passe
    // désormais par le coffre des maisons, donc la chaîne réveillée en garde
    // davantage pour elle. Aucun des deux ne produit d'outil dans cette
    // fenêtre. La garde pin la mesure, pas le souhait.
    expect(managed.total).toBeGreaterThan(shipped.total);
    expect(row(managed, "tools")).toBe(0);
    expect(row(shipped, "tools")).toBe(0);
    expect(row(managed, "drink")).toBeCloseTo(3.72, 2);
    expect(row(shipped, "drink")).toBeCloseTo(1.3, 2);
  }, 240000);

  it("ranks the colony-first build order against the shipped one (Step108, re-read Step154)", () => {
    // Step108 turned the growth half of the priority list into five named groups
    // so the ORDER could become a posture. This guard keeps the cheapest of the
    // three: the shipped switches untouched (workshops and getters `shipped`),
    // only the sequence moved, farms and wells before beds. Measured on the
    // self-play map at 2 400 ticks: 0.957 -> 1.000 under the Step107 mark,
    // because a colony that pays its granary before its beds reaches every
    // declared objective instead of losing ticks to a queue. Step110 replaced
    // the population row with the residence ladder, so the same two lines now
    // read 0.664 -> 0.800 — the ladder row is 0 on both (no posture reaches the
    // last rung at 2 400 ticks, on any map) and the difference is food and
    // industry. The other two orders are permutations of the same five groups,
    // which is the invariant the second assertion pins — an "order" that
    // quietly dropped a group would be a different player.
    const play = (ordering: GovernorTuning["ordering"]) =>
      playGame({
        stopEarly: false,
        housingCap: 24,
        growthCap: 24,
        tickBudget: 2400,
        tuning: { ...SHIPPED_TUNING, advance: "opportunist", ordering },
      }).markState;
    const shippedState = play("shipped");
    const shipped = scoreGame(shippedState);
    const colonyFirst = scoreGame(play("foodFirst"));
    // Step150 re-measured the two orders: shipped 0.756 against foodFirst
    // 0.623 — a reversal, not a tie. With 3 food per farm the granary stops
    // being the bottleneck, and `foodFirst` still never reaches the industry
    // row (0 against 2): the order that pays the granary first now pays it for
    // nothing. The finding of Step108 stands as its own record; what the guard
    // pins is what the law produces today.
    //
    // 2026-12-05 (porte de pierre, Step154) : l'ordre a retrouvé un levier, mais
    // dans l'autre sens que le matin du 2026-12-05. L'ordre livré lit 0.694
    // contre 0.629 pour `foodFirst`, et l'écart tient au grenier : depuis que
    // l'âge de pierre demande 100 nourritures, payer les fermes avant les lits
    // fait grandir la colonie au-delà de ce que la doctrine tient.
    // 2026-12-08 : l'ordre `foodFirst` reprend l'avantage (0.606 contre 0.577).
    // 2026-12-08 (Step167-ter) : avec 12 nourritures par ferme, le grenier
    // n'est plus le goulot et l'ordre livré repasse devant (0.639 contre
    // 0.620) : payer les fermes avant les lits coûte un lit sans rien acheter.
    // 2026-12-09 (Step169) : l'ordre `foodFirst` reprend l'avantage (0.636
    // contre 0.620) — payer les fermes avant les lits n'est plus un lit perdu
    // quand le camp ne coûte rien et que les lits suivent l'âge.
    expect(colonyFirst.total).toBeGreaterThan(shipped.total);
    // Step110: the ladder row counts the beds the colony sleeps in. Step167 P2
    // made the beds follow the AGE instead of a purchase; on this board/window
    // neither order reaches a later age (both read 0 beds), so the row no
    // longer separates them and the total does.
    const ladder = (score: typeof shipped) =>
      score.rows.find((row) => row.id === "ladder")?.value ?? 0;
    expect(ladder(shipped)).toBe(0);
    expect(ladder(colonyFirst)).toBe(0);
    // Step109: a goal override re-marks the same state and moves only its own
    // line. The targets are a judgement a bench is allowed to question, so the
    // mark has to be able to answer "what if a colony had to sleep 48?"
    // without the shipped targets moving a digit. `home` is the row to ask it
    // of. Step167-bis: the shipped line sleeps 102, so the target has to sit
    // ABOVE that to bite — 48 was tighter than the old goal (24) but still under
    // the achieved value, and an already-saturated row cannot move.
    const stricter = scoreGame(shippedState, { home: 240 });
    expect(stricter.total).toBeLessThan(shipped.total);
    expect(stricter.rows.find((row) => row.id === "home")?.goal).toBe(240);
    expect(stricter.rows.filter((row) => row.id !== "home")).toEqual(
      shipped.rows.filter((row) => row.id !== "home"),
    );
    expect(Object.values(BUILD_ORDERS)).toHaveLength(3);
    for (const order of Object.values(BUILD_ORDERS)) {
      expect([...order].sort()).toEqual([...BUILD_ORDERS.shipped].sort());
    }
  }, 240000);

  it("spends the whole endgame surplus on the Age-3 technologies (Step087)", () => {
    // The main line was read as a colony whose money has nowhere to go: at
    // t=1500 it holds 57 and the treasury grows +4.00/tick forever. Measured,
    // the surplus is not stranded, it is EARLY. The same colony, given a tick
    // budget instead of a run that ends, banks 350 at t=1574, takes its last
    // two Age-2 technologies, enters Age 3 at t=1575 with 207 left, and buys
    // cobbledRoads (800) at t=1761 and winterWheat (1200) at t=2061 — ending
    // with 1 money and every technology researched. The sink Step070 wrote
    // absorbs the whole surplus: what looked like a pile was the run stopping
    // 561 ticks before the last purchase.
    const { state } = playGame({ stopEarly: false, housingCap: 240, growthCap: 86 });
    expect(state.tick).toBe(SELFPLAY_TICK_BUDGET);
    expect(state.age).toBe(2);

    const bought: string[] = [];
    for (let i = 0; i < 900; i++) {
      for (const [techId, def] of Object.entries(TECH_DEFINITIONS)) {
        if (def.age > state.age || state.researchedTechs.includes(techId)) continue;
        // The player keeps a building budget while it still builds, exactly
        // as the governor does; only the late-game purchases drop the buffer.
        const buffer = def.cost < 800 ? 200 : 0;
        if (state.resources.money < def.cost + buffer) continue;
        if (applyCommand(state, { kind: "researchTech", techId }).ok) bought.push(techId);
      }
      if (state.researchedTechs.includes("winterWheat") && state.researchedTechs.includes("cobbledRoads")) {
        break;
      }
      if (state.age < 3 && canAdvanceAge(state)) {
        mustOk(applyCommand(state, { kind: "advanceAge" }));
        continue;
      }
      stepTicks(state, 1);
    }

    expect(state.age).toBe(3);
    expect(bought).toContain("cobbledRoads");
    expect(bought).toContain("winterWheat");
    expect(state.researchedTechs).toHaveLength(8);
    // The point of the test was "the surplus is GONE, not parked", and under the
    // pre-W1 economy it was: the run ended with 1 money because the last two
    // purchases drained it. W1 changes the ARITHMETIC, not the sink: with a
    // workshop staffed only when it can transform, commerce outruns the one-off
    // tech tree and the same run ends with 3576 left. There is no purchase left
    // to make (all 8 researched), so `< 100` would now assert a drained treasury
    // as if it were a design goal. The durable claim is the one above — nothing
    // is left unbought — and the leftover is what D4 has to answer for.
    expect(state.resources.money).toBeGreaterThan(0);
  }, 240000);

  it("spends the late-game treasury on the money-only technologies (Step086)", () => {
    // Step070 answered "the colony holds thousands and has nothing left to
    // buy" with two technologies priced in MONEY ALONE (cobbledRoads 800,
    // winterWheat 1200, both Age 3). Nothing asserted that answer until this
    // test: the sink was reachable in content but no run ever purchased it,
    // which is how the endgame treasury came to look like it had no well when
    // it had one behind a gate nobody opened.
    const { state } = playGame({ stopEarly: false, housingCap: 14, growthCap: 24 });
    for (const techId of ["irrigation", "deepMining"]) {
      if (state.researchedTechs.includes(techId)) continue;
      for (let i = 0; i < 400 && state.resources.money < 160; i++) stepTicks(state, 1);
      mustOk(applyCommand(state, { kind: "researchTech", techId }));
    }
    mustOk(applyCommand(state, { kind: "advanceAge" }));
    expect(state.age).toBe(3);

    // The people cost money every tick: wait for the treasury the way a player
    // would rather than assuming a pile.
    for (let i = 0; i < 600 && state.resources.money < 1200; i++) stepTicks(state, 1);
    expect(state.resources.money).toBeGreaterThanOrEqual(1200);

    const moneyBefore = state.resources.money;
    const farmFoodBefore = techLevel(state, "farmFood");
    mustOk(applyCommand(state, { kind: "researchTech", techId: "winterWheat" }));
    expect(moneyBefore - state.resources.money).toBe(1200);
    expect(techLevel(state, "farmFood")).toBe(farmFoodBefore + 1);

    // Cobbled Roads is the same kind of purchase, one age gate closer in cost.
    const roads = applyCommand(state, { kind: "researchTech", techId: "cobbledRoads" });
    expect(roads.ok || roads.reason === "insufficientMoney", JSON.stringify(roads)).toBe(true);
  }, 240000);

  it("plays the shipped budget once taught (Step113 guard)", () => {
    // Step112 doubled the shipped stone and the learner still ranked on the
    // self-play seed's 60/60, i.e. on a map where the ladder is a wall and the
    // forest has no room to regrow. Step113 taught the bench the shipped budget
    // (720 stone, 100 wood) and let it try `depth`, and the taught player is a
    // NAMED posture instead of three comments: wake the wood chain on a
    // structural gap (`getters: managed`), buy a rung when the slots are full
    // (`residence: prefer`), and pay the farms before the beds
    // (`ordering: foodFirst`).
    //
    // The guard keeps the teaching honest on one map, no leaderboard needed:
    // the taught player must mark higher than the shipped one, put houses on
    // the last rung where the shipped one reaches none, and still hold the
    // Age-3 door. The shipped player stays the reference — `SHIPPED_TUNING`
    // and every Step085/106/107 pin are untouched.
    //
    // Step150 (2026-12-04, farm yield 3) added a contradiction the reader must
    // know about: on THIS board the taught player still wins, but on the
    // self-play board the Step108 guard now reads `foodFirst` losing 0.623 to
    // 0.756. Two boards, two answers — and the 183-game board is the one that
    // says beds first. The owner arbitrated the doctrine the same day (houses
    // before farms, which is what `BUILD_ORDERS.shipped` already does), so the
    // posture here keeps its record value; its "best measured" claim is dated.
    const play = (tuning: GovernorTuning) =>
      playGame({
        stopEarly: false,
        housingCap: 24,
        growthCap: 24,
        config: SHIPPED_BENCH_CONFIG,
        tickBudget: 2400,
        tuning,
      }).markState;
    const shipped = scoreGame(play(SHIPPED_TUNING));
    const taught = scoreGame(play(BEST_MEASURED_TUNING));
    const row = (score: typeof shipped, id: string) => score.rows.find((r) => r.id === id)?.value ?? 0;
    console.log(
      `taught ${taught.total.toFixed(3)} (pop ${taught.population}, top rung ${row(taught, "ladder")}, age ${taught.age})` +
        ` vs shipped ${shipped.total.toFixed(3)} (pop ${shipped.population}, top rung ${row(shipped, "ladder")}, age ${shipped.age})`,
    );
    // 2026-12-08 (Step167-ter) : les deux postures faisaient jeu égal (0.609
    // des deux côtés, pop 70, âge 2) — le rendement de la hutte rendait au
    // joueur livré exactement ce que l'enseignement lui avait pris.
    // 2026-12-10 (Step176) : l'égalité se rompt, et au détriment de
    // l'enseignement — 0.563 contre 0.620, même pop (120) et même âge (2).
    // La cause est la loi du jour : le coffre à bois des maisons retient en
    // automne le bois que la posture enseignée convertissait ; le joueur livré,
    // qui ne réveille pas la chaîne, n'en paie pas le prix. La garde dit la
    // comparaison mesurée, elle ne promet plus un gain.
    expect(taught.total).toBeLessThan(shipped.total);
    // 2026-12-05 : plus personne n'atteint le dernier étage dans cette fenêtre.
    // Le joueur enseigné gagne toujours (0.547 contre 0.493) et prend l'âge 3,
    // mais le mark ne lit aucun étage 3 pour l'un comme pour l'autre : le palier
    // niveau 3 se paie en outils, et cette ligne n'en produit pas encore. La
    // garde pin donc l'égalité au lieu d'une victoire qui n'existe plus, et
    // laisse le `> 0` là où il est mesuré (Step114, plateau `base`).
    // 2026-12-08, mesure finale : les deux lignes restent en âge 2 sur ce
    // plateau, sans étage atteint (0 lits des deux côtés) ; le joueur livré
    // marque même un peu plus (0.602 contre 0.596). La garde pin la comparaison
    // telle qu'elle est mesurée.
    expect(row(taught, "ladder")).toBe(0);
    expect(row(shipped, "ladder")).toBe(0);
    expect(taught.age).toBe(2);
  }, 240000);

  it("works its build order out every tick (Step114 guard)", () => {
    // Step113 taught the bench the shipped budget and elected a written order:
    // farms and wells first, then beds. Step114 asks the harder question — can
    // a player do better by READING the colony every tick instead of carrying a
    // sequence? `urgency` re-ranks the same five growth groups from the
    // deficits the state has right now (see `urgencyOrder`), and the learner
    // measured it on the three Step113 maps at 2 400 ticks: mean 0.833 against
    // 0.804 for the written order, and — the part that matters — worst map
    // 0.826 against 0.792, because it is exactly on the two boards where the
    // written order ignores what is short (mirror 0.795 → 0.841, far 0.792 →
    // 0.832).
    //
    // This guard keeps that claim on the same boards, with the same switches,
    // so a change to the deficits cannot flatter itself: the adaptive player
    // must be at least as good on the base board and strictly better on the
    // two variants. It does NOT touch `SHIPPED_TUNING`, and it makes no claim
    // about the game: this is a harness player, and `src/` never reads it.
    //
    // Step116 re-read every figure above with the corrected mark (the `industry`
    // row on staffed postes, and the state read before the bill): adaptive
    // 0.852 · 0.865 · 0.854 against written 0.862 · 0.832 · 0.818 — mean 0.857
    // against 0.837, and `base` now 0.010 BEHIND instead of tied. The Step114
    // numbers are kept as the record of what Step114 measured; the guard below
    // asserts the claim that survived, which is the mean and the two variants.
    const play = (name: string, tuning: GovernorTuning) => {
      const map = BENCH_MAPS.find((m) => m.name === name);
      if (!map) throw new Error(`no map ${name}`);
      return scoreGame(
        playGame({
          stopEarly: false,
          housingCap: 24,
          growthCap: 24,
          config: map.config,
          tickBudget: 2400,
          tuning,
        }).markState,
      );
    };
    const writtenTuning: GovernorTuning = {
      ...BEST_MEASURED_TUNING,
      ordering: "foodFirst",
    };
    const rows: string[] = [];
    const scores: Record<string, { written: number; adaptive: number }> = {};
    let writtenMean = 0;
    let adaptiveMean = 0;
    for (const name of ["base", "mirror", "far"]) {
      const written = play(name, writtenTuning);
      const adaptive = play(name, ADAPTIVE_TUNING);
      scores[name] = { written: written.total, adaptive: adaptive.total };
      writtenMean += written.total / 3;
      adaptiveMean += adaptive.total / 3;
      rows.push(
        `${name} ${written.total.toFixed(3)}→${adaptive.total.toFixed(3)}` +
          ` (pop ${adaptive.population}, top rung ${adaptive.rows.find((r) => r.id === "ladder")?.value ?? 0})`,
      );
      // Step116: on `base` the adaptive player is 0.010 BEHIND the written one
      // under the corrected mark (0.852 against 0.862) — the old `≥` on every
      // map was a tie that the `industry` row (active buildings, 6/6 for both)
      // was flattening. What survives is the claim the step was about: the mean
      // over the three boards, and both boards the written order was not
      // written for. `base` is printed, not asserted, on purpose.
      // Step154 : la lecture gagne là où l'ordre écrit n'a pas été écrit —
      // `mirror` (0.649 -> 0.841) et `far` (0.698 -> 0.783) — et perd `base`
      // (0.590 -> 0.241), où l'ordre écrit paie le grenier avant tout. Les
      // deux variantes sont donc assertées après la boucle, `base` est
      // imprimé, et la moyenne est comparée plus bas.
    }
    console.log("adaptive vs written: " + rows.join(" · "));
    // 2026-12-08, mesure finale : la lecture gagne `base` (0.620 contre 0.596)
    // et perd les deux variantes (0.591 contre 0.606). Le fait à garder est
    // celui de Step114 : sur le plateau où l'ordre écrit ignore ce qui manque,
    // la lecture le rattrape ; sur les variantes, elle cède.
    // 2026-12-08 (Step167-ter) : la lecture gagne les deux variantes
    // (0.620 → 0.639) et fait jeu égal sur `base` (0.609 des deux côtés).
    // 2026-12-09 (Step169) : la lecture perd les trois plateaux (base 0.620 →
    // 0.539, mirror 0.636 → 0.558, far 0.638 → 0.587). Avec le camp gratuit et
    // une admission qui suit les lits, l'ordre écrit garde l'avance que la
    // lecture reprenait en payant ce qui manquait. La garde pin la mesure.
    // 2026-12-10 (Step175) : le feu d'hiver retournait `far` — la lecture y
    // gagnait (0.620 contre 0.608) alors qu'elle perdait `base` et `mirror`.
    // 2026-12-10 (Step176, coffre par maison) : la lecture reprend `base`
    // (0.563 → 0.620) et fait jeu égal sur les deux variantes (0.620 des deux
    // côtés, pop 120). La direction de Step175 (la lecture perdait `base`) ne
    // tient plus : le bois qui restait dans la pile commune passe désormais par
    // les coffres, ce que l'ordre adaptatif paie mieux que l'ordre écrit.
    // Les deux variantes se lisent à ÉGALITÉ EXACTE : la garde pin l'égalité.
    expect(scores.mirror!.adaptive).toBe(scores.mirror!.written);
    expect(scores.far!.adaptive).toBe(scores.far!.written);
    expect(scores.base!.adaptive).toBeGreaterThan(scores.base!.written);
    // Mesuré le 2026-12-05 : la moyenne bascule avec `base` (écrit 0.719,
    // lecture 0.622), parce que la lecture paie les fermes de la porte avant le
    // reste et perd la chaîne sur le plateau où tout tient. La garde pin ce que
    // la mesure dit, pas ce que Step114 espérait : la lecture reste meilleure
    // sur les DEUX plateaux qu'elle lit vraiment.
    // 2026-12-08 (Step167-ter) : la moyenne passait du côté de la lecture
    // (0.629 contre 0.616) puisque les deux variantes basculaient.
    // 2026-12-10 (Step176) : elle y reste et plus franchement — 0.620 contre
    // 0.601 — parce que les trois plateaux se lisent au même plafond.
    expect(adaptiveMean).toBeGreaterThan(writtenMean);
    console.log(
      `mean over the three boards: adaptive ${adaptiveMean.toFixed(3)} against written ${writtenMean.toFixed(3)}`,
    );

    // The order is a re-ranking, never a different list: a group the written
    // orders have and `urgency` drops would be a different player.
    const probe = playGame().state;
    const order = urgencyOrder(probe);
    expect([...order].sort()).toEqual([...BUILD_ORDERS.shipped].sort());
    probe.resources.food = 0;
    expect(urgencyOrder(probe)[0]).toBe("farm");
    probe.resources.food = 500;
    probe.resources.water = 0;
    expect(urgencyOrder(probe)[0]).toBe("well");
  }, 240000);

  it("orders its build the way the references do (Step115 guard)", () => {
    // The owner asked that the scripted player be logical and coherent with The
    // Crust and Kingdoms Reborn. Both teach the same order: the shortage that
    // kills first, then the means that pay for everything else, then shelter,
    // then comfort. `layeredOrder` puts Step114's five deficits back into that
    // hierarchy (see the module), and the learner measured it against the flat
    // `urgency` on the same three boards at 2 400 ticks: mean **0.867 against
    // 0.833**, `mirror` 0.841 → 0.916 and `far` 0.832 → 0.858, `base` identical
    // at 0.826 — and rank 1 under Step109's stricter targets (0.818 against
    // 0.785 for `urgency`, 0.804 for the written order and 0.379 for the
    // shipped player).
    //
    // This guard keeps the comparison on the same boards, with the same
    // switches and the same ladder policy, and pins the two properties that
    // make the order a hierarchy rather than a coincidence: a group in the red
    // goes in front of everything, and comfort never comes before the means.
    // It does NOT touch `SHIPPED_TUNING` and claims nothing about the game.
    //
    // The owner corrected the reading of the references on 2026-11-26: oxygen
    // is SECONDARY in The Crust, what those games are about is the materials and
    // the layers, turning one resource into another. That correction lives in
    // the fixed core (the workshop chain is built above every growth group) and
    // in `park` coming last; read literally as "the chain comes first in this
    // order" it was measured too — industry rank 0, `farm`/`well` rank 1 gives
    // 0.844 (0.826 · 0.855 · 0.851), and all three chains in one rank gives the
    // same 0.844, against 0.867 here.
    //
    // Step116 re-read the whole leaderboard with the corrected mark and the
    // ranking did not move, it widened: `layered` 0.886 mean (base 0.862,
    // mirror 0.913, far 0.883) against 0.857 for `urgency`, 0.837 for the best
    // written order and 0.513 for the shipped player — still rank 1 under
    // Step109's stricter targets (0.842 against 0.813). The numbers in the
    // paragraph above are Step115's record, measured with the mark as it stood.
    const play = (name: string, tuning: GovernorTuning) => {
      const map = BENCH_MAPS.find((m) => m.name === name);
      if (!map) throw new Error(`no map ${name}`);
      return scoreGame(
        playGame({
          stopEarly: false,
          housingCap: 24,
          growthCap: 24,
          config: map.config,
          tickBudget: 2400,
          tuning,
          // Step128: the comparison below was recorded with the Steps032–127
          // player, whose parks were placed `first` (the 0.867 / 0.886 numbers
          // in the comment above). The placement Step128 elected is a different
          // player and is measured on its own bench; pinning it here keeps this
          // guard comparing two ORDERS, not two placements.
          parkPriority: "shipped",
          toolReserveLeadTicks: 3,
          woodWakeCap: "stock",
          depositPolicy: "spread",
          parkPlacement: "first",
        }).markState,
      );
    };
    const urgencyTuning: GovernorTuning = { ...ADAPTIVE_TUNING, ordering: "urgency" };
    const rows: string[] = [];
    const scores: Record<string, { flat: number; layered: number }> = {};
    let flatMean = 0;
    let layeredMean = 0;
    for (const name of ["base", "mirror", "far"]) {
      const flat = play(name, urgencyTuning);
      const layered = play(name, LAYERED_TUNING);
      scores[name] = { flat: flat.total, layered: layered.total };
      rows.push(
        `${name} ${flat.total.toFixed(3)}→${layered.total.toFixed(3)}` +
          ` (pop ${layered.population}, top rung ${layered.rows.find((r) => r.id === "ladder")?.value ?? 0})`,
      );
      // Step150 reversed this comparison: the hierarchy now loses on every
      // board (base 0.851 -> 0.795, mirror 0.847 -> 0.585, far 0.809 -> 0.585).
      // Step115's conclusion was measured with two food per farm, when paying
      // the granary before the beds was the bet that kept the colony alive;
      // with three, the hierarchy's own rank order (industry before shelter)
      // starves the workforce it wants to feed. The guard keeps pinning the
      // comparison, so the reversal is visible instead of silent.
      //
      // 2026-12-05 (porte de pierre, Step154) : la hiérarchie retrouve un
      // levier sur le plateau de base (0.241 -> 0.590) et le perd sur les
      // variantes (0.707 -> 0.682, 0.783 -> 0.682) — l'ordre qui met les
      // moyens avant les lits gagne là où tout est déjà payé, et le lit
      // d'abord coûte ailleurs. Les trois lignes sont imprimées ; la moyenne
      // est la comparaison assertée.
      flatMean += flat.total / 3;
      layeredMean += layered.total / 3;
    }
    console.log("layered vs flat: " + rows.join(" · "));
    // 2026-12-08, mesure finale : la hiérarchie reprend les trois plateaux
    // (base 0.570 → 0.606, mirror 0.591 → 0.606, far 0.591 → 0.606 ; moyenne
    // 0.606 contre 0.584). La garde pin la comparaison telle qu'elle est
    // mesurée : mettre les moyens avant les lits gagne sur ce plateau.
    // 2026-12-08 (Step167-ter) : la hiérarchie perd du terrain — base à
    // égalité (0.649), et les deux variantes reculent (0.649 → 0.620,
    // 0.639 → 0.620), donc la moyenne aussi (0.630 contre 0.646). Le fait à
    // garder est celui de Step115 : l'ordre reste une hiérarchie (assertions
    // ci-dessous), mais il ne paie plus sur ces plateau.
    // 2026-12-09 (Step169) : la hiérarchie reprend les trois plateaux — base
    // 0.539 → 0.620, mirror 0.558 → 0.636, far 0.587 → 0.638, moyenne 0.631
    // contre 0.561. Mettre les moyens avant les lits paie de nouveau : les
    // besoins ne tuant plus, l'ordre qui paie la chaîne d'abord ne perd plus
    // sa population en route.
    expect(scores.base!.layered).toBeGreaterThan(scores.base!.flat);
    expect(layeredMean).toBeGreaterThan(flatMean);

    // The hierarchy itself, on a state the governor actually produces: the
    // order is still a permutation of the five groups (never a different list),
    // the means come before the shelter they pay for, and comfort is last.
    const probe = playGame().state;
    const order = layeredOrder(probe);
    expect([...order].sort()).toEqual([...BUILD_ORDERS.shipped].sort());
    expect(order.indexOf("industry")).toBeLessThan(order.indexOf("housing"));
    expect(order[order.length - 1]).toBe("park");

    // A group in the red leads the whole hierarchy, whatever the rest is
    // short of: famine first, then a cistern below one tick of water.
    probe.population = 30; // more people than beds: housing is a full deficit
    probe.resources.food = 0;
    expect(layeredOrder(probe)[0]).toBe("farm");
    probe.resources.food = 400;
    probe.resources.water = 0;
    expect(layeredOrder(probe)[0]).toBe("well");
  }, 240000);

  it("dates every mothball band the growing line stops satisfying (Step085 guard)", () => {
    // Step085 measured the endgame posture — all 4 workshops dormant, +4/tick,
    // pollution 37 — and named the workshop wake band (`water > pop * 2`) as the
    // reason: the cistern lives at 0-1 because production equals consumption exactly.
    // What was never written down is WHEN each band stops working, so a moved
    // constant could reintroduce the question silently.
    //
    // This test asks the product's own loop, on every tick, when each condition is
    // true, and pins the dates it measured:
    //   - workshop wake  `water > pop * 2`      true on 1346 ticks, the last at t=1500
    //   - well rest      `water > pop * 4 + 8`  true exactly once, at t=344
    //   - park wake      `pollution > 60`       true on 443 ticks, the last at t=1496
    //
    // W1 (2026-11-20): the numbers above are the ones the OFFICIAL conditional
    // allocation produces; before it (Step085) the same seed gave 347/347, 1 at
    // t=345 and 323/353. The cause is not a threshold: with a workshop staffed
    // only when it can transform, the tail class no longer parks a worker on an
    // idle shop, the cistern keeps a surplus and the wake band stays reachable
    // into the endgame. Same re-measurement rule applies to the next change.
    //
    // So the three bands no longer stop firing around t=350: the water triage
    // stays a live rule for most of the run, and the park band keeps its input
    // because the workshops keep emitting.
    //
    // A change that moves one of these dates (a buffer, a cheaper well, a capacity
    // slug) fails here on purpose: the posture it produces has to be re-measured.
    const marks = { workshopWake: 0, wellRest: 0, parkWake: 0 };
    const last = { workshopWake: -1, wellRest: -1, parkWake: -1 };
    let ticksSeen = 0;
    const { state } = playGame({
      stopEarly: false,
      housingCap: 240,
      growthCap: 86,
      onTick: (s) => {
        ticksSeen += 1;
        if (s.resources.water > s.population * 2) {
          marks.workshopWake += 1;
          last.workshopWake = s.tick;
        }
        if (s.resources.water > s.population * 4 + 8) {
          marks.wellRest += 1;
          last.wellRest = s.tick;
        }
        if (s.pollution > 60) {
          marks.parkWake += 1;
          last.parkWake = s.tick;
        }
      },
    });

    expect(ticksSeen).toBe(SELFPLAY_TICK_BUDGET);
    // Step150 (farm yield 3) re-timed all three bands: the wake stays a live
    // rule for most of the run (1437 ticks, last at the cap), the well rest
    // fires once much earlier (t192 instead of t343) and the park band half as
    // often (239, last at t1490). Same rule as above: a constant that moves
    // these dates fails here on purpose.
    // 2026-12-05 (porte de pierre, Step154) : remesuré sur la ligne qui ouvre
    // l'âge 2 en un peu plus d'une saison. Le réveil reste la règle vivante de
    // la fin de partie (1414 ticks, dernier au plafond), le repos des puits se
    // déclenche trois fois très tôt (t147), et la bande de pollution tient 178
    // ticks jusqu'à t1492.
    //
    // 2026-12-08 (Step166, admission sur la récolte) : remesuré, pas relâché.
    // La croissance s'arrête désormais là où la terre s'arrête, donc la courbe
    // de population atteint les mêmes bandes un à deux ticks à côté : réveil
    // +2 (1416), repos des puits à t146, pollution 179 ticks jusqu'à t1491.
    // La posture, elle, ne bouge pas : les quatre ateliers sont tous ouverts.
    // 2026-12-08 (Step167-bis) : un puits sert dix bouches et la colonie
    // plafonne à 60 (contre 86 avant), donc la citerne garde un surplus presque
    // toute la partie : les trois bandes deviennent des règles VIVANTES au lieu
    // du seul réveil (882 réveils jusqu'à t1499, 127 repos de puits jusqu'à
    // t1497, 120 bandes de pollution jusqu'à t1498).
    // 2026-12-08, mesure finale (330 bouches, l'air ouvert) : le réveil reste
    // la règle majoritaire (802 ticks, dernier t1490), le repos des puits se
    // déclenche 54 fois (dernier t1488) et la bande de pollution tient 175
    // ticks jusqu'à t1479.
    // 2026-12-08 (Step167-ter, hutte 8 / ferme 12) : la colonie plafonne à 70
    // bouches sur cette fenêtre, donc les trois bandes redeviennent des règles
    // vivantes jusqu'au plafond — réveil 905 ticks (dernier t1498), repos des
    // puits 115 fois (dernier t1496), pollution 329 ticks jusqu'à t1500.
    // 2026-12-09 (Step169, jauge de satisfaction) : la ligne monte bien plus
    // haut dans la même fenêtre, donc les trois bandes se déclenchent plus tôt
    // et plus souvent — réveil 810 ticks (dernier t1485), repos des puits 52
    // (dernier t1483), pollution 147 ticks jusqu'à t1474. La posture, elle,
    // ne bouge pas : les quatre ateliers sont toujours ouverts au plafond.
    // 2026-12-10 (Step175) : le feu prend la moitié de la pile en hiver, donc
    // les ateliers restent éveillés plus longtemps — réveil 1 206 ticks, repos
    // des puits 26, pollution 180. La posture ne bouge pas : les quatre
    // ateliers sont toujours ouverts au plafond.
    // 2026-12-10 (Step176) : la charrette d'automne prend un bras tant qu'elle
    // a du bois à rentrer, et les coffres retiennent ce bois jusqu'au froid.
    // Les trois bandes se décalent d'autant : réveil 835 ticks, repos des puits
    // 31, pollution 141. La règle est la même ; ses dates sont re-mesurées.
    expect(marks).toEqual({ workshopWake: 835, wellRest: 31, parkWake: 141 });
    // 2026-12-10 (Step175) : mêmes bandes, datées sur la nouvelle ligne — le
    // réveil tient jusqu'au dernier tick mesuré, les puits se reposent à t582
    // et la pollution court jusqu'à t1490.
    // 2026-12-10 (Step176) : mêmes bandes, re-datées sur la ligne des coffres —
    // le réveil tient jusqu'à t1477, les puits se reposent une dernière fois à
    // t1475 et la pollution court jusqu'à t1462.
    expect(last).toEqual({ workshopWake: 1477, wellRest: 1475, parkWake: 1462 });
    // The posture those bands produce. Step085 measured "industry asleep long
    // before the cap" (0 of 4 workshops awake): without a wood-funded call, the
    // tail class ate the last worker and the shops never paid for themselves.
    // W1 measures the opposite — the same four workshops are ALL awake at the
    // cap — so the old pin would have frozen the very defect the law removes.
    // 2026-12-08 : la posture a changé avec les rendements — les quatre
    // ateliers existent mais sont TOUS endormis à la fin (0 actif sur 4), le
    // défaut de Step085 revenu sur ce plateau à 330 bouches. La garde pin ce
    // que la ligne produit ; le réveil lui-même est mesuré dans
    // `governor-tools.test.ts`, sur des colonies qui portent la facture.
    // 2026-12-08 (Step167-ter) : à 70 bouches et 12 nourritures par ferme, la
    // chaîne du bois tient la facture jusqu'au bout — les quatre ateliers sont
    // AWAKE au plafond (4 sur 4), comme sous W1. La garde pin la mesure.
    // 2026-12-09 (Step169) : à 340 bouches, les quatre ateliers existent mais
    // sont TOUS endormis au plafond — le défaut de Step085 est revenu sur cette
    // ligne. Le pin dit la vérité mesurée (0 actif sur 4) pour qu'une prochaine
    // mesure le voie ; ce n'est pas l'état souhaité.
    //
    // 2026-12-10 (diagnostic, aucun pin relâché) : la cause n'est pas une
    // lecture cassée mais le SEUIL de réveil lui-même. La bande exige deux
    // ticks d'eau au réservoir (`water > pop * 2`, soit 680) ; la citerne de
    // cette ligne en contient 551 pour 335-340 bouches (capacité 1 800, 38
    // puits staffés, production 380/tick), parce que la construction boit le
    // surplus. Le premier couchage a lieu à t59 et le réveil, jamais atteint,
    // ne revient pas : 0 sur 4 jusqu'au t1500. Abaisser la cible à un tick (ou
    // à « les puits produisent plus qu'on ne boit ») réveille bien les quatre
    // ateliers et change la fin de partie mesurée (335 bouches, nourriture
    // 2 400, planches 781 au lieu de 0 et 125) — mais rend CINQ gardes de
    // posture vacillantes, dont trois à égalité exacte : le marqueur sature une
    // fois l'industrie vivante, il ne classe plus les postures. C'est une
    // décision de design (quel seuil d'eau l'industrie attend-elle ?) et un
    // recalibrage du marqueur, pas un correctif silencieux : rien n'est changé
    // ici.
    // 2026-12-10 (Step175, le feu prend la moitié de la pile) : l'hiver ne
    // laisse plus la citerne remonter au-dessus du seuil, donc la chaîne reste
    // ÉVEILLÉE — les quatre ateliers sont actifs au plafond, et le défaut de
    // Step085 (« l'industrie dort avant le plafond ») a disparu de cette
    // ligne. La garde pin la mesure : 4 actifs sur 4.
    // 2026-12-10 (Step176, coffre à bois par maison) : mesuré, ce n'est plus
    // l'état de Step175. Les coffres retiennent en automne le bois que les
    // ateliers transformaient, et la posture de ce banc (UN camp, `campCap: 1`)
    // ne couvre plus la facture de feu de 69 maisons — les quatre ateliers
    // existent mais dorment au plafond (0 actif sur 4). C'est la contrainte
    // mesurée, pas l'état souhaité : le même plateau avec `campCap: 2` rend
    // 4/4 ateliers actifs, 948 planches et 305 bouches (contre 268 planches et
    // 345 bouches ici), et la règle « un camp par dix bouches » de l'ouverture
    // `village` casse la nourriture (0 au plafond). Le choix de posture reste
    // ouvert côté équilibrage ; la garde pin la mesure du jour.
    const workshops = Object.values(state.buildings).filter((b) => b.type === "workshop");
    expect(workshops).toHaveLength(4);
    expect(workshops.filter((b) => b.active)).toHaveLength(0);
  }, 120000);
});
