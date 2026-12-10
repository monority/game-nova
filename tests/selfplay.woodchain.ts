import type { GameState } from "@/domain/simulation/state.js";
import type { TickFlows } from "@/domain/simulation/tick.js";
import { cellKey, orthogonalNeighbors } from "@/domain/shared/cells.js";
import { isActive } from "@/domain/building/building.js";
import { isRestingForTools } from "@/domain/building/tools.js";
import { staffingDecision } from "@/domain/jobs/jobs.js";
import { isEligibleWorkplace } from "@/domain/jobs/jobs.access.js";
import { allRoadCells } from "@/domain/road/road.js";

/**
 * Step124 — diagnostic de la chaîne du bois, HARNais uniquement.
 *
 * Step123 a laissé une question ouverte : sur `far`, 60 des 100 unités de bois
 * initiales restent dans le gisement alors que les ateliers manquent de
 * matière. Ce module mesure chaque maillon de la chaîne sur l'état réel :
 *
 *   gisement disponible → camp adjacent → camp éligible → camp staffé →
 *   bois extrait → bois disponible pour les ateliers → atelier staffé →
 *   atelier nourri → planches/outils.
 *
 * Aucune règle n'est lue autrement que par les fonctions du jeu
 * (`isEligibleWorkplace`, `isRestingForTools`, `plankThroughput`) : les
 * compteurs ne font que constater. Rien ici n'écrit dans l'état, rien n'est
 * importé par `src/`.
 *
 * Deux précautions de mesure, explicites :
 *  - l'extraction par camp est lue comme la BAISSE des gisements adjacents
 *    entre deux ticks (le delta que `produceWood` a écrit). Deux camps sur la
 *    même cellule se partagent la baisse à parts égales, et ce partage est
 *    compté (`sharedCellTicks`) au lieu d'être caché ;
 *  - la repousse des parcs (phase 8) peut précéder la lecture : une hausse est
 *    comptée comme `regrown`, jamais comme une extraction négative. Un tick où
 *    la même cellule est à la fois coupée et regrossie est signalé
 *    (`mixedCellTicks`), et `flowGap` publie l'écart avec `flows.woodProduced`.
 */

export interface CampTrace {
  id: string;
  x: number;
  y: number;
  /** Tick où le camp est apparu dans l'état (chantier compris). */
  builtTick: number;
  /** Cellules de gisement adjacentes et leur capacité à la première lecture. */
  ownPile: Array<{ cell: string; capacity: number }>;
  inactiveTicks: number;
  ineligibleTicks: number;
  unstaffedTicks: number;
  /** Parmi `unstaffedTicks` : le seau de bras était vide à son tour. */
  unstaffedNoWorkersTicks: number;
  /** Parmi `unstaffedTicks` : aucune raison nommée par la décision. */
  unstaffedOtherTicks: number;
  restingTicks: number;
  staffedTicks: number;
  /** Staffé, pas au repos, et n'a rien coupé ce tick. */
  noCutTicks: number;
  /** Parmi `noCutTicks` : le gisement adjacent était vide après le tick. */
  noDepositTicks: number;
  /** Parmi `noCutTicks` : le gisement adjacent avait encore du bois. */
  shareZeroTicks: number;
  extracted: number;
  firstStaffedTick: number | null;
  firstCutTick: number | null;
  lastCutTick: number | null;
  firstNoCutTick: number | null;
}

export interface DepositTrace {
  cell: string;
  capacity: number;
  /**
   * Cases adjacentes libres à la première lecture (hors décor, route, dépôt,
   * bâtiment) : un camp POUVAIT-il y être construit ? C'est la question
   * « gisement accessible », distincte de « un camp y est ».
   */
  openAdjacentCells: number;
  /** Première quantité restante lue (celle du premier échantillon). */
  firstRemaining: number;
  remaining: number;
  exhaustTick: number | null;
  /** Ticks avec du stock et AUCUN camp adjacent (bois que personne ne sert). */
  unservedTicks: number;
  /** Ticks avec du stock, un camp adjacent, mais aucun qui coupe. */
  idleWithCampTicks: number;
  /** Ticks avec du stock et au moins un camp adjacent qui coupe. */
  servedTicks: number;
  /** Step125 — bois réellement prélevé sur cette cellule, cumulé. */
  taken: number;
  /** Step125 — bois rendu à cette cellule par la repousse, cumulé. */
  regrown: number;
  /** Step125 — premier / dernier tick où cette cellule a perdu du bois. */
  firstCutTick: number | null;
  lastCutTick: number | null;
}

export interface WoodChain {
  /** Restes par cellule au tick précédent ; null au premier échantillon. */
  prev: Record<string, number> | null;
  /**
   * Drapeaux `staffed` du tick PRÉCÉDENT, tous bâtiments. L'affectation est la
   * dernière phase : le drapeau écrit à la fin du tick N sert à la production
   * du tick N+1. Pour attribuer une extraction à son camp — et compter les
   * ateliers qui ont réellement transformé — il faut donc l'affectation d'avant,
   * pas celle que l'état d'après tick publie (qui décrit déjà le tick suivant).
   */
  prevStaffed: Record<string, boolean>;
  camps: Map<string, CampTrace>;
  deposits: Map<string, DepositTrace>;
  ticks: number;
  starvedTicks: number;
  starvedUnits: number;
  shopStaffedTicks: number;
  shopFedTicks: number;
  /** Bois ≥ 2 au moment de la transformation, et AUCUN atelier staffé. */
  woodIdleNoShopTicks: number;
  /** Ticks de pénurie attribués à chaque cause (non exclusifs). */
  starvedUnservedPileTicks: number;
  starvedEmptyAdjacentTicks: number;
  starvedCampIdleTicks: number;
  starvedDemandTicks: number;
  extractedByCamps: number;
  extractedByCenter: number;
  extractedUnattributed: number;
  regrown: number;
  sharedCellTicks: number;
  flowGap: number;
  flowGapTicks: number;
  firstCampBuiltTick: number | null;
  firstCampStaffedTick: number | null;
  firstCutTick: number | null;
  lastCutTick: number | null;
  firstExhaustTick: number | null;
  firstStarvedShopTick: number | null;
  lastStarvedShopTick: number | null;
  firstWoodIdleNoShopTick: number | null;
  firstUnservedPileTick: number | null;
  firstCampNoCutTick: number | null;
  campsOnSharedPile: number;
}

export function emptyWoodChain(): WoodChain {
  return {
    prev: null,
    prevStaffed: {},
    camps: new Map(),
    deposits: new Map(),
    ticks: 0,
    starvedTicks: 0,
    starvedUnits: 0,
    shopStaffedTicks: 0,
    shopFedTicks: 0,
    woodIdleNoShopTicks: 0,
    starvedUnservedPileTicks: 0,
    starvedEmptyAdjacentTicks: 0,
    starvedCampIdleTicks: 0,
    starvedDemandTicks: 0,
    extractedByCamps: 0,
    extractedByCenter: 0,
    extractedUnattributed: 0,
    regrown: 0,
    sharedCellTicks: 0,
    flowGap: 0,
    flowGapTicks: 0,
    firstCampBuiltTick: null,
    firstCampStaffedTick: null,
    firstCutTick: null,
    lastCutTick: null,
    firstExhaustTick: null,
    firstStarvedShopTick: null,
    lastStarvedShopTick: null,
    firstWoodIdleNoShopTick: null,
    firstUnservedPileTick: null,
    firstCampNoCutTick: null,
    campsOnSharedPile: 0,
  };
}

function openAdjacentCells(state: GameState, cell: string): number {
  const [x = 0, y = 0] = cell.split(",").map(Number);
  const occupied = allRoadCells(state.roads);
  for (const b of Object.values(state.buildings)) occupied.add(cellKey(b.x, b.y));
  let open = 0;
  for (const n of orthogonalNeighbors(x, y)) {
    const key = cellKey(n.x, n.y);
    if (n.x < 0 || n.y < 0 || n.x >= state.world.width || n.y >= state.world.height) continue;
    if (state.world.blockedCells[key] === true) continue;
    if (occupied.has(key)) continue;
    if (state.woodDeposits[key] || state.stoneDeposits[key]) continue;
    open += 1;
  }
  return open;
}

function adjacentDepositCells(state: GameState, x: number, y: number): string[] {
  return orthogonalNeighbors(x, y)
    .map((n) => cellKey(n.x, n.y))
    .filter((key) => state.woodDeposits[key] !== undefined);
}

function adjacentRemaining(
  state: GameState,
  remaining: (cell: string) => number,
  x: number,
  y: number,
): number {
  let sum = 0;
  for (const cell of adjacentDepositCells(state, x, y)) sum += remaining(cell);
  return sum;
}

/**
 * Un échantillon par tick, APRÈS le tick (même point de lecture que les
 * compteurs de `learn-governor`). `prev` porte le tick précédent : son absence
 * au premier appel est assumée (un tick d'extraction non attribué, avant tout
 * camp, documenté dans le rapport).
 */
export function sampleWoodChain(chain: WoodChain, state: GameState, flows: TickFlows): void {
  chain.ticks += 1;
  const now: Record<string, number> = {};
  for (const [cell, deposit] of Object.entries(state.woodDeposits)) now[cell] = deposit.remaining;

  // ---- deltas par cellule (extraction / repousse) --------------------------
  const delta = new Map<string, number>();
  if (chain.prev) {
    for (const cell of new Set([...Object.keys(now), ...Object.keys(chain.prev)])) {
      const d = (now[cell] ?? 0) - (chain.prev[cell] ?? 0);
      if (d !== 0) delta.set(cell, d);
    }
  }

  const roadCells = allRoadCells(state.roads);
  const camps = Object.values(state.buildings).filter((b) => b.type === "lumberCamp");
  const center = Object.values(state.buildings).find((b) => b.type === "colonyCenter");

  // ---- camps : état, éligibilité, staffing ---------------------------------
  // La décision d'affectation est pure : la rejouer sur cet état reproduit
  // exactement les drapeaux `staffed` que la dernière phase vient d'écrire, et
  // donne donc la raison de chaque poste non staffé sans la réinventer. Elle
  // n'est calculée que s'il y a vraiment un camp éligible non staffé à
  // expliquer : une décision par tick et par camp coûterait cher au banc.
  const needsReason = camps.some(
    (b) => isActive(b) && isEligibleWorkplace(b, roadCells) && !b.staffed,
  );
  const decision = needsReason ? staffingDecision(state) : null;
  // `cutting` = qui a réellement pu couper CE tick : l'affectation de la fin du
  // tick précédent (`prevStaffed`), l'état actif d'aujourd'hui et le repos pour
  // outils du tick (recalculé en début de tick).
  const cutting = new Set<string>();
  for (const camp of camps) {
    if (chain.prevStaffed[camp.id] !== true) continue;
    if (!isActive(camp)) continue;
    if (isRestingForTools(state, camp)) continue;
    cutting.add(camp.id);
  }
  for (const camp of camps) {
    let trace = chain.camps.get(camp.id);
    if (!trace) {
      trace = {
        id: camp.id,
        x: camp.x,
        y: camp.y,
        builtTick: state.tick,
        ownPile: adjacentDepositCells(state, camp.x, camp.y).map((cell) => ({
          cell,
          capacity: state.woodDeposits[cell]?.capacity ?? 0,
        })),
        inactiveTicks: 0,
        ineligibleTicks: 0,
        unstaffedTicks: 0,
        unstaffedNoWorkersTicks: 0,
        unstaffedOtherTicks: 0,
        restingTicks: 0,
        staffedTicks: 0,
        noCutTicks: 0,
        noDepositTicks: 0,
        shareZeroTicks: 0,
        extracted: 0,
        firstStaffedTick: null,
        firstCutTick: null,
        lastCutTick: null,
        firstNoCutTick: null,
      };
      chain.camps.set(camp.id, trace);
      if (chain.firstCampBuiltTick === null) chain.firstCampBuiltTick = state.tick;
    }
    // Statuts lus sur l'état d'après tick : ils décrivent l'affectation que la
    // dernière phase vient d'écrire, donc le tick SUIVANT (contrat de timing).
    const active = isActive(camp);
    const eligible = active && isEligibleWorkplace(camp, roadCells);
    const resting = isRestingForTools(state, camp);
    if (!active) trace.inactiveTicks += 1;
    else if (!eligible) trace.ineligibleTicks += 1;
    else if (!camp.staffed) {
      trace.unstaffedTicks += 1;
      // La décision d'affectation est pure et rejouable sur cet état : sa
      // rejection dit exactement pourquoi le poste n'a pas reçu de bras.
      const reason = decision?.rejected.get(camp.id);
      if (reason === "no-workers") trace.unstaffedNoWorkersTicks += 1;
      else trace.unstaffedOtherTicks += 1;
    } else {
      trace.staffedTicks += 1;
      if (trace.firstStaffedTick === null) trace.firstStaffedTick = state.tick;
      if (chain.firstCampStaffedTick === null) chain.firstCampStaffedTick = state.tick;
      if (resting) trace.restingTicks += 1;
    }
  }

  // ---- attribution de la baisse, cellule par cellule ----------------------
  let campCut = 0;
  let centerCut = 0;
  let unattributed = 0;
  let regrown = 0;
  /** Coupe du tick, par camp (répartie à parts égales sur une cellule partagée). */
  const cutByCamp = new Map<string, number>();
  for (const [cell, d] of delta) {
    if (d > 0) {
      regrown += d;
      continue;
    }
    const taken = -d;
    const staffedAdjacent = camps.filter(
      (b) => cutting.has(b.id) && adjacentDepositCells(state, b.x, b.y).includes(cell),
    );
    if (staffedAdjacent.length > 1) chain.sharedCellTicks += 1;
    if (staffedAdjacent.length > 0) {
      const share = taken / staffedAdjacent.length;
      for (const camp of staffedAdjacent) {
        const trace = chain.camps.get(camp.id);
        if (trace) trace.extracted += share;
        cutByCamp.set(camp.id, (cutByCamp.get(camp.id) ?? 0) + share);
      }
      campCut += taken;
    } else if (
      center &&
      adjacentDepositCells(state, center.x, center.y).includes(cell)
    ) {
      centerCut += taken;
    } else {
      // Une baisse sans camp staffé ni centre adjacent n'a pas d'auteur
      // observable dans l'état : elle est publiée, jamais répartie au hasard.
      unattributed += taken;
    }
  }
  chain.extractedByCamps += campCut;
  chain.extractedByCenter += centerCut;
  chain.extractedUnattributed += unattributed;
  chain.regrown += regrown;
  const observed = campCut + centerCut + unattributed;
  if (chain.prev) {
    const gap = Math.abs(flows.woodProduced - observed);
    if (gap > 1e-9) {
      chain.flowGap += gap;
      chain.flowGapTicks += 1;
    }
  }

  // ---- gisements : stock, desserte, épuisement ----------------------------
  let unservedPileThisTick = false;
  for (const [cell, deposit] of Object.entries(state.woodDeposits)) {
    let trace = chain.deposits.get(cell);
    if (!trace) {
      trace = {
        cell,
        capacity: deposit.capacity,
        openAdjacentCells: openAdjacentCells(state, cell),
        firstRemaining: deposit.remaining,
        remaining: deposit.remaining,
        exhaustTick: null,
        unservedTicks: 0,
        idleWithCampTicks: 0,
        servedTicks: 0,
        taken: 0,
        regrown: 0,
        firstCutTick: null,
        lastCutTick: null,
      };
      chain.deposits.set(cell, trace);
    }
    const move = delta.get(cell) ?? 0;
    if (move < 0) {
      trace.taken += -move;
      trace.firstCutTick ??= state.tick;
      trace.lastCutTick = state.tick;
    } else if (move > 0) {
      trace.regrown += move;
    }
    const previous = chain.prev?.[cell] ?? deposit.remaining;
    trace.remaining = deposit.remaining;
    if (previous > 0 && deposit.remaining === 0) {
      trace.exhaustTick = state.tick;
      if (chain.firstExhaustTick === null) chain.firstExhaustTick = state.tick;
    }
    if (deposit.remaining > 0) {
      const adjacent = camps.filter((b) =>
        adjacentDepositCells(state, b.x, b.y).includes(cell),
      );
      if (adjacent.length === 0) {
        trace.unservedTicks += 1;
        unservedPileThisTick = true;
        if (chain.firstUnservedPileTick === null) chain.firstUnservedPileTick = state.tick;
      } else if (adjacent.some((b) => cutting.has(b.id))) {
        trace.servedTicks += 1;
      } else {
        trace.idleWithCampTicks += 1;
      }
    }
  }

  // ---- camps : coupe réelle du tick (après attribution) -------------------
  for (const camp of camps) {
    if (!cutting.has(camp.id)) continue;
    const trace = chain.camps.get(camp.id);
    if (!trace) continue;
    if ((cutByCamp.get(camp.id) ?? 0) > 0) {
      trace.firstCutTick ??= state.tick;
      trace.lastCutTick = state.tick;
      chain.firstCutTick ??= state.tick;
      chain.lastCutTick = state.tick;
    } else {
      trace.noCutTicks += 1;
      trace.firstNoCutTick ??= state.tick;
      chain.firstCampNoCutTick ??= state.tick;
      const remaining = adjacentRemaining(
        state,
        (cell) => state.woodDeposits[cell]?.remaining ?? 0,
        camp.x,
        camp.y,
      );
      if (remaining === 0) trace.noDepositTicks += 1;
      else trace.shareZeroTicks += 1;
    }
  }

  // ---- ateliers : bois disponible au moment de produire -------------------
  // Phase 4 lit le bois APRÈS la coupe (phase 3) : stock d'après tick + bois
  // consommé par la transformation = le stock que la phase 4 a vu.
  const woodAtProduction = state.resources.wood + flows.woodConsumed;
  // Même décalage que pour les camps : la phase 4 d'un tick lit l'affectation
  // écrite à la fin du tick précédent. On compte donc les ateliers qui ont
  // réellement pu transformer CE tick, pas ceux que l'état destine au suivant.
  const shopsStaffed = Object.values(state.buildings).filter(
    (b) =>
      b.type === "workshop" &&
      isActive(b) &&
      chain.prevStaffed[b.id] === true &&
      !isRestingForTools(state, b),
  ).length;
  const fed = Math.min(Math.floor(woodAtProduction / 2), shopsStaffed);
  chain.shopStaffedTicks += shopsStaffed;
  chain.shopFedTicks += fed;
  const starving = shopsStaffed - fed;
  if (starving > 0) {
    chain.starvedTicks += 1;
    chain.starvedUnits += starving;
    chain.firstStarvedShopTick ??= state.tick;
    chain.lastStarvedShopTick = state.tick;
    if (unservedPileThisTick) chain.starvedUnservedPileTicks += 1;
    const campsWithStock = camps.filter(
      (b) => adjacentRemaining(state, (cell) => state.woodDeposits[cell]?.remaining ?? 0, b.x, b.y) > 0,
    );
    if (campsWithStock.length === 0) chain.starvedEmptyAdjacentTicks += 1;
    const idleCampWithStock = campsWithStock.some(
      (b) => !isActive(b) || !b.staffed || isRestingForTools(state, b),
    );
    if (idleCampWithStock) chain.starvedCampIdleTicks += 1;
    if (campCut > 0) chain.starvedDemandTicks += 1;
  }
  if (woodAtProduction >= 2 && shopsStaffed === 0) {
    chain.woodIdleNoShopTicks += 1;
    chain.firstWoodIdleNoShopTick ??= state.tick;
  }

  chain.prev = now;
  chain.prevStaffed = {};
  for (const building of Object.values(state.buildings)) {
    chain.prevStaffed[building.id] = building.staffed;
  }
}

/** Camps qui partagent au moins une cellule de gisement avec un autre camp. */
function quantifySharedPiles(chain: WoodChain): number {
  const camps = [...chain.camps.values()];
  let shared = 0;
  for (const camp of camps) {
    const cells = new Set(camp.ownPile.map((p) => p.cell));
    const other = camps.some(
      (c) => c.id !== camp.id && c.ownPile.some((p) => cells.has(p.cell)),
    );
    if (other) shared += 1;
  }
  return shared;
}

export interface WoodChainSummary {
  camps: Array<Omit<CampTrace, "extracted"> & { extracted: number }>;
  deposits: DepositTrace[];
  starvedTicks: number;
  starvedUnits: number;
  starvedUnservedPileTicks: number;
  starvedEmptyAdjacentTicks: number;
  starvedCampIdleTicks: number;
  starvedDemandTicks: number;
  woodIdleNoShopTicks: number;
  shopStaffedTicks: number;
  shopFedTicks: number;
  extractedByCamps: number;
  extractedByCenter: number;
  extractedUnattributed: number;
  regrown: number;
  sharedCellTicks: number;
  flowGap: number;
  flowGapTicks: number;
  firstCampBuiltTick: number | null;
  firstCampStaffedTick: number | null;
  firstCutTick: number | null;
  lastCutTick: number | null;
  firstExhaustTick: number | null;
  firstStarvedShopTick: number | null;
  lastStarvedShopTick: number | null;
  firstWoodIdleNoShopTick: number | null;
  firstUnservedPileTick: number | null;
  firstCampNoCutTick: number | null;
  campsOnSharedPile: number;
}

export function summarizeWoodChain(chain: WoodChain): WoodChainSummary {
  return {
    camps: [...chain.camps.values()].map((c) => ({
      ...c,
      extracted: Math.round(c.extracted * 100) / 100,
    })),
    deposits: [...chain.deposits.values()],
    starvedTicks: chain.starvedTicks,
    starvedUnits: chain.starvedUnits,
    starvedUnservedPileTicks: chain.starvedUnservedPileTicks,
    starvedEmptyAdjacentTicks: chain.starvedEmptyAdjacentTicks,
    starvedCampIdleTicks: chain.starvedCampIdleTicks,
    starvedDemandTicks: chain.starvedDemandTicks,
    woodIdleNoShopTicks: chain.woodIdleNoShopTicks,
    shopStaffedTicks: chain.shopStaffedTicks,
    shopFedTicks: chain.shopFedTicks,
    extractedByCamps: chain.extractedByCamps,
    extractedByCenter: chain.extractedByCenter,
    extractedUnattributed: chain.extractedUnattributed,
    regrown: chain.regrown,
    sharedCellTicks: chain.sharedCellTicks,
    flowGap: chain.flowGap,
    flowGapTicks: chain.flowGapTicks,
    firstCampBuiltTick: chain.firstCampBuiltTick,
    firstCampStaffedTick: chain.firstCampStaffedTick,
    firstCutTick: chain.firstCutTick,
    lastCutTick: chain.lastCutTick,
    firstExhaustTick: chain.firstExhaustTick,
    firstStarvedShopTick: chain.firstStarvedShopTick,
    lastStarvedShopTick: chain.lastStarvedShopTick,
    firstWoodIdleNoShopTick: chain.firstWoodIdleNoShopTick,
    firstUnservedPileTick: chain.firstUnservedPileTick,
    firstCampNoCutTick: chain.firstCampNoCutTick,
    campsOnSharedPile: quantifySharedPiles(chain),
  };
}
