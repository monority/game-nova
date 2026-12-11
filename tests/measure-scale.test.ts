import { describe, expect, it } from "vitest";
import type { GameState } from "@/domain/simulation/state.js";
import { createInitialState } from "@/domain/simulation/state.js";
import { applyCommand } from "@/domain/simulation/commands.js";
import { cellKey } from "@/domain/shared/cells.js";
import { allRoadCells } from "@/domain/road/road.js";
import { emptyTickFlows, stepSimulation } from "@/domain/simulation/tick.js";
import type { BuildingType } from "@/content/buildings.js";
import { getColonyStats } from "@/application/queries/stats.js";
import { getStaffingOverview } from "@/application/queries/staffing.js";
import { getAlerts, getResourceSummaries } from "@/application/queries/analysis.js";
import { canAdvanceAge, evaluateMilestones } from "@/domain/progression/progression.js";
import { parseSave, saveToString, serialize } from "@/application/persistence/save.js";
import { playGame, SELFPLAY_CONFIG } from "./selfplay.governor.js";

/**
 * Step103 — banc d'échelle (opt-in).
 *
 * La garde E2E mesure le rendu à l'échelle D2 ; elle ne dit rien de ce que
 * coûte une colonie plus grosse. Ce banc ne mesure QUE le coût CPU des
 * tranches que la boucle appelle à chaque tick, sur deux états :
 *
 * - `governor` : ce que le self-play atteint vraiment avec les lois du jeu
 *   (plafonds de construction haussés — politique, pas règle) ;
 * - `authored` : une colonie posée par commandes (~100 habitants), pour
 *   mesurer le coût au-delà de ce que le gouverneur sait construire. Les
 *   bâtiments passent par les vrais `placeBuilding`/`placeRoads` ; seuls les
 *   stocks et la population sont posés, comme une fixture de test.
 *
 * Le rendu ne se mesure qu'au navigateur : le JSON de sauvegarde imprimé ici
 * permet de charger exactement le même état dans la page.
 *
 *   MEASURE_SCALE=1 node node_modules/vitest/vitest.mjs run tests/measure-scale.test.ts
 *
 * Sans la variable, rien ne tourne : ce n'est pas une porte de régression.
 */

const ENABLED = import.meta.env.MEASURE_SCALE === "1";

const HOUSING_CAP = 60;
const GROWTH_CAP = 60;
const CAMP_CAP = 4;
const WORKSHOP_CAP = 10;
const BUILD_BUDGET = 4_000;

const TICK_SAMPLES = 300;
const TICK_WARMUP = 20;
const REFRESH_SAMPLES = 200;
const PARSE_SAMPLES = 50;

/** La boucle d'échelle appelle tick PUIS refresh : le refresh est mesuré en
 *  couple avec le tick, puis le tick déjà chiffré en est retiré. */
function refreshOnce(state: GameState, flows: ReturnType<typeof emptyTickFlows>): void {
  const staffing = getStaffingOverview(state);
  getColonyStats(state, flows, staffing);
  const summaries = getResourceSummaries(state);
  getAlerts(state, summaries, staffing);
  evaluateMilestones(state, state.age);
  canAdvanceAge(state);
}

function ms(fn: () => void): number {
  const start = performance.now();
  fn();
  return performance.now() - start;
}

function perCall(totalMs: number, calls: number): number {
  return Math.round((totalMs / calls) * 1000) / 1000;
}

/** Cellules libres (pas de relief, gisement, route ni bâtiment). */
function freeCells(state: GameState): Array<{ x: number; y: number }> {
  const taken = allRoadCells(state.roads);
  for (const b of Object.values(state.buildings)) taken.add(cellKey(b.x, b.y));
  for (const key of Object.keys(state.woodDeposits)) taken.add(key);
  for (const key of Object.keys(state.stoneDeposits)) taken.add(key);
  const cells: Array<{ x: number; y: number }> = [];
  for (let y = 0; y < state.world.height; y++) {
    for (let x = 0; x < state.world.width; x++) {
      const key = cellKey(x, y);
      if (state.world.blockedCells[key] || taken.has(key)) continue;
      cells.push({ x, y });
    }
  }
  return cells;
}

/**
 * Une colonie à l'échelle, posée par les vrais commandes.
 *
 * Le staffing exige une route adjacente (jobs.ts) : une trame de rues sur un
 * rang sur deux rend chaque parcelle constructible éligible. Sans elle, la
 * colonie mesurée mourrait de faim et les chiffres décriraient un cas
 * dégénéré, pas une grande colonie.
 */
function authorScaleColony(): GameState {
  const state = createInitialState(SELFPLAY_CONFIG);
  state.resources.money = 1_000_000_000;
  state.resources.planks = 100_000;
  state.resources.stone = 100_000;
  // Step179 : le banc mesure la charge d'une grande colonie, pas la
  // recherche ; l'entrepôt demande Maçonnerie, on la donne.
  state.researchedTechs.push("masonry");

  const roadCells = new Set<string>();
  // Une rue tous les trois rangs : deux rangs constructibles par rue, ce qui
  // laisse assez de parcelles pour 150+ bâtiments sur la carte livrée 16×16.
  for (let y = 2; y < state.world.height; y += 3) {
    const row: string[] = [];
    const existingRoads = allRoadCells(state.roads);
    for (let x = 0; x < state.world.width; x++) {
      const key = cellKey(x, y);
      if (state.world.blockedCells[key] || state.woodDeposits[key] || state.stoneDeposits[key]) {
        continue;
      }
      if (existingRoads.has(key)) {
        roadCells.add(key);
        continue;
      }
      if (Object.values(state.buildings).some((b) => b.x === x && b.y === y)) continue;
      row.push(key);
    }
    if (row.length === 0) continue;
    const result = applyCommand(state, { kind: "placeRoads", cells: row });
    if (!result.ok) throw new Error(`rue refusée: ${result.reason}`);
    for (const key of row) roadCells.add(key);
  }

  const buildable = freeCells(state).filter(({ x, y }) =>
    [
      { x: x + 1, y },
      { x: x - 1, y },
      { x, y: y + 1 },
      { x, y: y - 1 },
    ].some((c) => roadCells.has(cellKey(c.x, c.y))),
  );
  let cursor = 0;
  const nextCell = (): { x: number; y: number } => {
    const cell = buildable[cursor++];
    if (!cell) {
      throw new Error(
        `plus de parcelle routière libre (${buildable.length} pour ${plan.reduce((n, [, c]) => n + c, 0)})`,
      );
    }
    return cell;
  };

  // Colonie dense et cohérente avec les lois : 27 fermes + 27 puits nourrissent
  // et abreuvent 50 habitants (2/tick chacun), avec quatre unités de marge. Les
  // postes d'industrie passent après le vital dans l'ordre de staffing : ils
  // restent en partie non pourvus, ce qui est le comportement livré, pas une
  // triche du banc. La somme tient dans les 116 parcelles routières mesurées
  // sur la carte 16×16 livrée.
  const plan: Array<[BuildingType, number]> = [
    ["residence", 50],
    ["farm", 27],
    ["well", 27],
    ["lumberCamp", 4],
    ["workshop", 3],
    ["warehouse", 1],
  ];
  // Le banc charge une colonie, il ne mesure pas le coût de son chantier :
  // 50 maisons valaient 150 bois, plus que le stock de départ, et le fixture
  // mourait en `insufficientWood` sans rien mesurer (2026-12-09). L'atelier
  // est verrouillé en âge 1 depuis Step167 : le banc se pose en âge 2 pour
  // garder l'industrie dans la charge.
  state.age = 2;
  state.resources.money = 1_000_000_000;
  state.resources.wood = 10_000;
  state.resources.planks = 10_000;
  state.resources.stone = 10_000;
  for (const [type, count] of plan) {
    for (let i = 0; i < count; i++) {
      const cell = nextCell();
      const result = applyCommand(state, { kind: "placeBuilding", type, x: cell.x, y: cell.y });
      if (!result.ok) throw new Error(`placement ${type} refusé: ${result.reason}`);
    }
  }

  // Chantiers : deux ticks de construction, puis la colonie se peuple.
  for (let i = 0; i < 4; i++) stepSimulation(state, emptyTickFlows());
  state.population = 50;
  state.resources.food = 300;
  state.resources.water = 300;
  // Une charge doit rester une charge : sans réserve, la colonie s'éteint
  // pendant l'échantillonnage et on mesurerait une colonie qui rétrécit.
  state.resources.money = 1_000_000_000;
  state.resources.tools = 1_000_000;
  state.resources.wood = 10_000;
  state.resources.planks = 10_000;
  state.resources.stone = 10_000;
  // On laisse la colonie trouver son équilibre (admission jusqu'à la capacité
  // de logement, puis régime de croisière) : mesurer une population qui bouge
  // encore rendrait la comparaison entre tranches douteuse.
  for (let i = 0; i < 150; i++) stepSimulation(state, emptyTickFlows());
  return state;
}

interface ScaleRow {
  colony: string;
  tick: number;
  population: number;
  /** Population à la fin des ticks mesurés : dit si l'état est resté stable. */
  populationEnd: number;
  buildings: number;
  roads: number;
  saveBytes: number;
  saveCells: number;
  slices: Array<{ slice: string; msPerCall: number; calls: number }>;
}

function measureColony(label: string, state: GameState): ScaleRow {
  const buildings = Object.keys(state.buildings).length;
  const roads = Object.keys(state.roads.cells ?? state.roads).length;
  const saveText = saveToString(state);
  const doc = serialize(state);

  // Tick pur, sur une copie : la mesure ne dépend pas de l'état déjà chauffé.
  const tickState = structuredClone(state);
  const tickFlows = emptyTickFlows();
  for (let i = 0; i < TICK_WARMUP; i++) stepSimulation(tickState, tickFlows);
  const tickMs = ms(() => {
    for (let i = 0; i < TICK_SAMPLES; i++) stepSimulation(tickState, tickFlows);
  });
  const tickMsPerCall = tickMs / TICK_SAMPLES;
  const populationEnd = tickState.population;

  const refreshFlows = emptyTickFlows();
  for (let i = 0; i < TICK_WARMUP; i++) {
    stepSimulation(tickState, refreshFlows);
    refreshOnce(tickState, refreshFlows);
  }
  const loopMs = ms(() => {
    for (let i = 0; i < REFRESH_SAMPLES; i++) {
      stepSimulation(tickState, refreshFlows);
      refreshOnce(tickState, refreshFlows);
    }
  });
  const refreshOnlyMs = Math.max(0, loopMs - tickMsPerCall * REFRESH_SAMPLES);

  const saveMs = ms(() => {
    for (let i = 0; i < REFRESH_SAMPLES; i++) saveToString(tickState);
  });
  const parseMs = ms(() => {
    for (let i = 0; i < PARSE_SAMPLES; i++) parseSave(JSON.parse(saveText));
  });

  return {
    colony: label,
    tick: state.tick,
    population: state.population,
    populationEnd,
    buildings,
    roads,
    saveBytes: saveText.length,
    saveCells: doc.world.blockedCells.length,
    slices: [
      { slice: "tick", msPerCall: perCall(tickMs, TICK_SAMPLES), calls: TICK_SAMPLES },
      { slice: "refresh", msPerCall: perCall(refreshOnlyMs, REFRESH_SAMPLES), calls: REFRESH_SAMPLES },
      { slice: "save", msPerCall: perCall(saveMs, REFRESH_SAMPLES), calls: REFRESH_SAMPLES },
      { slice: "parse", msPerCall: perCall(parseMs, PARSE_SAMPLES), calls: PARSE_SAMPLES },
    ],
  };
}

describe("banc d'échelle (Step103)", () => {
  it.skipIf(!ENABLED)("mesure tick, refresh, sauvegarde et parse à grande colonie", () => {
    const governed = playGame({
      stopEarly: false,
      housingCap: HOUSING_CAP,
      growthCap: GROWTH_CAP,
      tickBudget: BUILD_BUDGET,
      campCap: CAMP_CAP,
      workshopCap: WORKSHOP_CAP,
    }).state;

    const authoredState = authorScaleColony();
    const rows = [measureColony("governor", governed), measureColony("authored", authoredState)];
    for (const row of rows) console.log(JSON.stringify({ step: 103, ...row }));
    // Le budget réel : 8 ticks/s à 8× = 125 ms par tick, rendu compris.
    console.log(JSON.stringify({ step: 103, budgetMsAt8x: 125 }));

    // Le rendu ne se mesure qu'au navigateur : à la demande, on imprime le
    // MÊME état en sauvegarde pour que le relevé navigateur charge exactement
    // la colonie chiffrée ici (les tests n'ont pas les types Node : on passe
    // par stdout, pas par le disque).
    if (import.meta.env.MEASURE_SCALE_SAVE === "1") {
      console.log(JSON.stringify({ step: 103, save: saveToString(authoredState) }));
    }

    // Sanity seulement : les chiffres sont le livrable, pas ces assertions.
    const authored = rows[1]!;
    expect(authored.population).toBeGreaterThan(30);
    // La charge doit rester stable pendant l'échantillonnage.
    expect(Math.abs(authored.populationEnd - authored.population)).toBeLessThanOrEqual(2);
    expect(authored.buildings).toBeGreaterThanOrEqual(130);
    for (const row of rows) {
      for (const slice of row.slices) expect(slice.msPerCall).toBeGreaterThan(0);
    }
  }, 300_000);
});
