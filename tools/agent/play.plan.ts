import type { GameState } from "@/domain/simulation/state.js";
import { applyCommand } from "@/domain/simulation/commands.js";
import { stepTicks } from "@/domain/simulation/tick.js";
import { getColonyStats } from "@/application/queries/stats.js";
import { getResourceSummaries } from "@/application/queries/analysis.js";
import { getStaffingOverview } from "@/application/queries/staffing.js";
import { admissionGate } from "@/domain/environment/environment.js";
import { foodSustainablePopulation } from "@/domain/storage/reserve.forecast.js";
import { BUILDING_DEFINITIONS, type BuildingType } from "@/content/buildings.js";
import { ROAD_MONEY_COST_PER_CELL } from "@/content/roads.js";
import { cellKey } from "@/domain/shared/cells.js";
import { asNumber, type Reply, type Session } from "./play.session.js";
import { isFree, neighbors } from "./play.board.js";
import { admissionNote, reserveTicks, signed } from "./play.report.js";

/**
 * Dry-run a plan (Step061): the arithmetic the first real play test had to do
 * by hand — "how many residents does this economy actually sustain?".
 *
 * The hypothetical buildings are placed on a CLONE of the live state through
 * the real command layer (so cell/road rules are the game's), money/planks/
 * water are topped up on that clone because affordability is not the question
 * (the real bill is priced from the definitions and reported separately), and
 * the clone is ticked with the population pinned so admission cannot inflate
 * the answer. The reading then composes the same queries as the UI, so the
 * capacity it prints is the game's own view of the plan.
 *
 * Step069 follow-up: the capacity is the doctrine's (food/water/housing), but
 * the headroom is what the air actually allows — the planned workshops and
 * quarries emit into the clone, and the gate is read on it afterwards.
 */
const PLAN_TICKS = 4;

interface PlanPlacement {
  type: BuildingType;
  x: number;
  y: number;
  road: string | null;
}

export function plan(session: Session, message: Record<string, unknown>): Reply {
  const entries = message.buildings;
  if (!Array.isArray(entries) || entries.length === 0) {
    return { ok: false, error: "plan needs `buildings`: [{\"type\":\"farm\",\"x\":3,\"y\":5}]" };
  }

  const clone: GameState = structuredClone(session.state);
  clone.resources.money = 1_000_000;
  clone.resources.planks = 1_000_000;
  clone.resources.water = 1_000_000;

  const placements: PlanPlacement[] = [];
  let cost = 0;
  for (let index = 0; index < entries.length; index++) {
    const entry = entries[index];
    if (typeof entry !== "object" || entry === null) {
      return { ok: false, error: `plan entry #${index + 1}: expected an object` };
    }
    const spec = entry as Record<string, unknown>;
    const typeName = spec.type;
    if (typeof typeName !== "string" || !(typeName in BUILDING_DEFINITIONS)) {
      return { ok: false, error: `plan entry #${index + 1}: unknown building type: ${String(typeName)}` };
    }
    const type = typeName as BuildingType;
    const x = Math.floor(asNumber(spec.x, -1));
    const y = Math.floor(asNumber(spec.y, -1));
    const def = BUILDING_DEFINITIONS[type];
    cost += def.moneyCost;

    let road: string | null = null;
    if (spec.road !== false) {
      const spot = neighbors(x, y).find((c) => isFree(clone, c.x, c.y));
      if (!spot) return { ok: false, error: `plan entry #${index + 1}: no free neighbour for a road cell` };
      const roadResult = applyCommand(clone, { kind: "placeRoads", cells: [cellKey(spot.x, spot.y)] });
      if (!roadResult.ok) return { ok: false, error: `plan entry #${index + 1}: road: ${roadResult.reason}` };
      cost += ROAD_MONEY_COST_PER_CELL;
      road = cellKey(spot.x, spot.y);
    }

    const placed = applyCommand(clone, { kind: "placeBuilding", type, x, y });
    if (!placed.ok) {
      return { ok: false, error: `plan entry #${index + 1} (${type} ${x},${y}): ${placed.reason}` };
    }
    placements.push({ type, x, y, road });
  }

  // Construction is 2 ticks, staffing lands at the end of a tick, production
  // reads the assignment from the previous one: 4 ticks reach the steady state.
  const pinnedPopulation = session.state.population;
  const ticks = Math.max(1, Math.min(20, Math.floor(asNumber(message.ticks, PLAN_TICKS))));
  for (let i = 0; i < ticks; i++) {
    clone.population = pinnedPopulation;
    stepTicks(clone, 1);
  }
  clone.population = pinnedPopulation;

  const stats = getColonyStats(clone);
  const summaries = getResourceSummaries(clone);
  const staffing = getStaffingOverview(clone);
  const reserve = summaries.food.reserve;
  // One resident eats 1 food and drinks 1 water per tick, so a water rate IS a
  // population count — but a food rate is NOT (Step069): at 3%/tick the
  // granary's fixed point stays negative until production covers the loss, so
  // the food ceiling is the doctrine's sustainable population, not the rate.
  const ceilings = [
    {
      name: "food",
      value: foodSustainablePopulation(summaries.food.productionPerTick, stats.foodCapacity),
    },
    { name: "water", value: Math.floor(summaries.water.productionPerTick) },
    { name: "housing", value: stats.housingCapacity },
  ];
  const binding = ceilings.reduce((lowest, c) => (c.value < lowest.value ? c : lowest));
  const capacity = binding.value;
  // Step069 follow-up: a numeric ceiling is not the whole answer — the air
  // gates admission too, and it gates it BINARY (quality < 25 freezes growth),
  // so it caps no population but voids the headroom. Read on the clone after
  // the plan: the planned workshops and quarries emit into it.
  const gate = admissionGate(clone);
  const headroom = capacity - pinnedPopulation;
  const treasury = Math.floor(session.state.resources.money);
  const affordable = cost <= treasury;

  const placedText = placements
    .map((p) => `${p.type} ${p.x},${p.y}${p.road ? ` (road ${p.road})` : ""}`)
    .join(" · ");
  const foodLine = reserve
    ? `food ${summaries.food.productionPerTick}/tick · eaten ${reserve.consumptionPerTick} · spoiled ${reserve.spoilagePerTick} · net ${signed(reserve.netPerTick)}/tick · reserve ${reserveTicks(reserve.equilibrium, reserve.consumptionPerTick)}/${reserve.targetTicks} ticks (${reserve.status})`
    : `food ${summaries.food.productionPerTick}/tick`;
  const reserveLine = reserve
    ? `  target ${reserve.target} food · granary ${reserve.capacity}${reserve.capacityShort ? " (target does not fit)" : ""} · needs ${reserve.productionForTarget.toFixed(1)}/tick · runs ${reserve.productionPerTick}/tick`
    : "";
  const text = [
    `plan +${placements.length} building(s) · cost ${cost}$ (${affordable ? "affordable" : `NOT affordable, short ${cost - treasury}$`} · treasury ${treasury}$) · projected t=${clone.tick}`,
    `  pop ${pinnedPopulation} (pinned) · housing ${stats.housingCapacity} · jobs ${staffing.staffed}/${staffing.eligible} staffed · no-road ${staffing.unconnected}`,
    `  ${foodLine}`,
    `  water ${summaries.water.productionPerTick}/tick · money net ${signed(stats.netMoneyPerTick)}/tick · pollution ${Math.round(stats.pollution)} (q${stats.envQuality}, net ${signed(stats.pollutionNetPerTick)})`,
    `  capacity ${capacity} resident(s) (binding: ${binding.name}) · headroom ${signed(headroom)}${admissionNote(gate)}`,
    reserveLine,
    `  placed: ${placedText}`,
  ]
    .filter((line) => line.length > 0)
    .join("\n");

  return {
    ok: true,
    text,
    data: {
      cost,
      affordable,
      projectedTick: clone.tick,
      population: pinnedPopulation,
      capacity,
      binding: binding.name,
      headroom,
      admission: {
        blocked: gate.blocked,
        quality: gate.quality,
        threshold: gate.threshold,
        ticksToClose: gate.ticksToClose,
      },
      housing: stats.housingCapacity,
      foodProductionPerTick: summaries.food.productionPerTick,
      food: reserve
        ? {
            production: reserve.productionPerTick,
            consumption: reserve.consumptionPerTick,
            spoilage: reserve.spoilagePerTick,
            net: reserve.netPerTick,
            status: reserve.status,
            target: reserve.target,
            targetTicks: reserve.targetTicks,
            equilibrium: reserve.equilibrium,
            capacity: reserve.capacity,
            capacityShort: reserve.capacityShort,
            productionForTarget: reserve.productionForTarget,
          }
        : null,
      waterProductionPerTick: summaries.water.productionPerTick,
      moneyNetPerTick: stats.netMoneyPerTick,
      jobs: { staffed: staffing.staffed, eligible: staffing.eligible, unconnected: staffing.unconnected },
      placements,
    },
  };
}
