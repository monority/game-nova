import type { GameState } from "@/domain/simulation/state.js";
import type { AdmissionGate } from "@/domain/environment/environment.js";
import type { FoodReserveForecast } from "@/domain/storage/reserve.forecast.js";
import { getColonyStats } from "@/application/queries/stats.js";
import { getAlerts, getResourceSummaries } from "@/application/queries/analysis.js";
import { getStaffingOverview } from "@/application/queries/staffing.js";
import { AGE_NAMES } from "@/content/progression.js";
import { allRoadCells } from "@/domain/road/road.js";
import { cellKey } from "@/domain/shared/cells.js";
import type { Session } from "./play.session.js";

/**
 * The reading side of the bench (Step153 pas 7): `report` and `map`, plus the
 * number-to-sentence helpers they share with `assess`. One decision lives
 * here — how a state is stated to an agent — and it is the only place that
 * decides it. Nothing in this module writes to the state.
 */

export const GLYPHS: Record<string, string> = {
  colonyCenter: "A",
  residence: "r",
  farm: "f",
  well: "w",
  workshop: "s",
  park: "p",
  warehouse: "h",
  lumberCamp: "c",
  quarry: "q",
};

export function signed(value: number): string {
  return (value >= 0 ? "+" : "") + value;
}

/** Reserve as the ticks of consumption it covers, e.g. "5.1". */
export function reserveTicks(reserve: number, consumption: number): string {
  return (consumption > 0 ? reserve / consumption : 0).toFixed(1);
}

/** ": reserve 5.1/5 ticks (funded)" — empty for a resource without a reserve. */
export function formatReserve(reserve: FoodReserveForecast | undefined): string {
  if (!reserve) return "";
  return ` · reserve ${reserveTicks(reserve.equilibrium, reserve.consumptionPerTick)}/${reserve.targetTicks} ticks (${reserve.status})`;
}

/**
 * Tail of a headroom line: the air gate stated as a state, never as advice.
 * Pollution gates admission binary — it names no population — so it is reported
 * BESIDE a numeric headroom instead of lowering a ceiling that food, water and
 * housing really do set.
 */
export function admissionNote(gate: AdmissionGate): string {
  if (gate.blocked) {
    return ` · admission frozen (air quality ${gate.quality} < ${gate.threshold})`;
  }
  if (gate.ticksToClose !== null && gate.ticksToClose > 0) {
    return ` · air closes admission in ${gate.ticksToClose} ticks`;
  }
  return "";
}

/** Step079: the bill and the next departure, when they are real. */
function waterCrisisNote(stats: ReturnType<typeof getColonyStats>): string {
  const parts: string[] = [];
  if (stats.waterEmergencyCostPerTick > 0) {
    parts.push(`bill ${stats.waterEmergencyCostPerTick}/tick (${stats.waterUnserved} unserved)`);
  }
  // Step169: thirst no longer removes a colonist; the counter is a measure of
  // how long the gauge has sat at its maximum.
  if (stats.waterCrisisTicks > 0) {
    parts.push(`pressure at max for ${stats.waterCrisisTicks} ticks`);
  }
  return parts.length === 0 ? "" : " · " + parts.join(" · ");
}

function depositTotals(deposits: GameState["woodDeposits"]): { remaining: number; capacity: number; cells: number } {
  let remaining = 0;
  let capacity = 0;
  const cells = Object.keys(deposits).length;
  for (const d of Object.values(deposits)) {
    remaining += d.remaining;
    capacity += d.capacity;
  }
  return { remaining, capacity, cells };
}

function countBuildings(state: GameState): Map<string, number> {
  const counts = new Map<string, number>();
  for (const b of Object.values(state.buildings)) {
    counts.set(b.type, (counts.get(b.type) ?? 0) + 1);
  }
  return counts;
}

function composition(state: GameState): string {
  const counts = countBuildings(state);
  return [...counts.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([type, n]) => `${GLYPHS[type] ?? type[0] ?? "?"}${n}`)
    .join(" ");
}

export function formatReport(session: Session): string {
  const state = session.state;
  const stats = getColonyStats(state);
  const summaries = getResourceSummaries(state);
  const alerts = getAlerts(state, summaries);
  const wood = depositTotals(state.woodDeposits);
  const stone = depositTotals(state.stoneDeposits);
  const ageName = AGE_NAMES[state.age] ?? `Age ${state.age}`;
  const lines: string[] = [
    `t=${state.tick} · age${state.age} ${ageName} · pop ${state.population}/${stats.housingCapacity} · money ${Math.floor(state.resources.money)} (net ${stats.netMoneyPerTick >= 0 ? "+" : ""}${stats.netMoneyPerTick}/tick) · bld ${Object.keys(state.buildings).length} (op ${stats.operationalBuildings})`,
    // Step069: production, eating and conservation are stated separately —
    // a balance alone let a colony losing 2/tick read "+0/tick".
    `food ${Math.floor(state.resources.food)}/${stats.foodCapacity} · prod ${summaries.food.productionPerTick} · eaten ${summaries.food.consumptionPerTick} · spoiled ${summaries.food.spoilagePerTick} · net ${signed(summaries.food.netPerTick)}/tick${formatReserve(summaries.food.reserve)}`,
    // Step078: coverage and pressure come from getColonyStats — the same
    // source as the stats panel, so the cockpit cannot read a second truth.
    `water ${Math.floor(state.resources.water)}/${stats.waterCapacity} (${signed(summaries.water.balancePerTick)}/tick) · coverage ${stats.waterCoveragePercent} % · pressure ${stats.waterPressure}/100 ${stats.waterPressureLevel}${waterCrisisNote(stats)} · wood ${Math.floor(state.resources.wood)} · stone ${Math.floor(state.resources.stone)} · planks ${Math.floor(state.resources.planks)}`,
    `workforce ${stats.staffedWorkplaces}/${stats.eligibleWorkplaces} · no-road ${getStaffingOverview(state).unconnected} · pollution ${Math.round(state.pollution)} (q${stats.envQuality}) · techs ${state.researchedTechs.length}${state.eventsEnabled ? ` · events ${state.eventFrequency}` : ""}`,
    `deposits: wood ${wood.remaining}/${wood.capacity} (${wood.cells} cells) · stone ${stone.remaining}/${stone.capacity} (${stone.cells} cells)`,
    `composition: ${composition(state) || "none"}`,
    `alerts: ${alerts.length === 0 ? "none" : ""}${alerts.length > 0 ? "\n" + alerts.map((a) => `  [${a.severity}] ${a.message}`).join("\n") : ""}`,
  ];
  return lines.join("\n");
}

export function formatMap(state: GameState): string {
  const roads = allRoadCells(state.roads);
  const byCell = new Map<string, string>();
  for (const b of Object.values(state.buildings)) {
    byCell.set(cellKey(b.x, b.y), GLYPHS[b.type] ?? (b.type[0] ?? "?").toUpperCase());
  }
  const rows: string[] = [];
  const ruler =
    "    " +
    Array.from({ length: state.world.width }, (_, x) => (x % 10 === 0 ? String(Math.floor(x / 10) % 10) : " ")).join("");
  rows.push(ruler);
  for (let y = 0; y < state.world.height; y++) {
    let row = "";
    for (let x = 0; x < state.world.width; x++) {
      const key = cellKey(x, y);
      const glyph = byCell.get(key);
      if (glyph) row += glyph;
      else if (roads.has(key)) row += "+";
      else if (state.woodDeposits[key] || state.stoneDeposits[key]) row += "#";
      else if (state.world.blockedCells[key]) row += "^";
      else row += ".";
    }
    rows.push(String(y).padStart(3, " ") + " " + row);
  }
  rows.push(`x=lane (column), y=row · A anchor · r residence · f farm · w well · s workshop · p park · h warehouse · c camp · q quarry · + road · # deposit · ^ terrain`);
  return rows.join("\n");
}
