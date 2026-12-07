import type { ColonyStats } from "@/application/queries/stats.js";
import type { ResourceForecast, SurvivalResource } from "@/application/queries/analysis.js";
import { ENV_QUALITY_ALERT_THRESHOLD } from "@/domain/environment/environment.js";
import { idleDetail, idleLine } from "../../copy/workforce.js";
import type { Materials, Money, People, Survival } from "./facts.js";

/**
 * One renderer per player block (Step162). Each writes only the facts of its
 * own section, so a change to the money line cannot touch the air row.
 */

/** Reserve status in the player's words, not the doctrine's. */
const RESERVE_DETAIL: Record<ColonyStats["foodReserveStatus"], string | null> = {
  deficit: "reserve in deficit",
  thin: "reserve thin",
  building: "reserve still building",
  funded: null,
  "storage-limited": "granary limits the reserve",
};

export function renderPeople(stats: ColonyStats, parts: People): void {
  parts.population.set(
    `${stats.population} / ${stats.housingCapacity}`,
    "",
    stats.population >= stats.housingCapacity ? "housing full — no new colonists" : null,
    "nova-value--warn",
  );

  const idleText = idleLine(stats);
  const workerDetail =
    idleText !== ""
      ? idleText
      : stats.spareWorkers > 0
        ? `${stats.spareWorkers} colonists without a post`
        : null;
  parts.workers.set(
    `${stats.staffedWorkplaces} / ${stats.eligibleWorkplaces} staffed`,
    "",
    workerDetail,
    idleText !== "" ? "nova-value--danger" : "nova-value--warn",
    idleDetail(stats) ||
      "Posts covered by a worker / posts in the colony. Every colonist can hold one post.",
  );
}

export function renderFood(
  stats: ColonyStats,
  forecasts: Map<SurvivalResource, ResourceForecast>,
  parts: Survival,
): void {
  const foodForecast = forecasts.get("food");
  const reserve = RESERVE_DETAIL[stats.foodReserveStatus];
  const pieces: string[] = [];
  if (foodForecast && foodForecast.ticksRemaining !== null) {
    pieces.push(
      foodForecast.ticksRemaining === 0
        ? "empty now"
        : `runs out in ${foodForecast.ticksRemaining} ticks`,
    );
  }
  if (reserve) pieces.push(reserve);
  parts.food.set(
    `${Math.floor(stats.resources.food)} / ${stats.foodCapacity}`,
    "",
    pieces.length > 0 ? pieces.join(" · ") : null,
    stats.foodReserveStatus === "deficit" || stats.foodReserveStatus === "thin"
      ? "nova-value--danger"
      : "nova-value--warn",
  );

  parts.lean.set(
    stats.seasonLean ? "now" : `in ${stats.leanSeasonTicksAway} ticks`,
    stats.leanSeasonCovered ? "" : "nova-value--danger",
    `${stats.leanSeasonShortfall} food ${stats.leanSeasonCovered ? "stored" : "short"}`,
    stats.leanSeasonCovered ? "nova-muted" : "nova-value--danger",
  );
}

export function renderWater(
  stats: ColonyStats,
  forecasts: Map<SurvivalResource, ResourceForecast>,
  parts: Survival,
): void {
  const waterForecast = forecasts.get("water");
  parts.water.set(
    `${Math.floor(stats.resources.water)} / ${stats.waterCapacity}`,
    "",
    stats.waterCoveragePercent < 100
      ? `${stats.waterUnserved} colonists thirsty`
      : waterForecast && waterForecast.ticksRemaining !== null
        ? waterForecast.ticksRemaining === 0
          ? "tank empty"
          : `runs out in ${waterForecast.ticksRemaining} ticks`
        : null,
    "nova-value--danger",
  );
}

export function renderAir(stats: ColonyStats, parts: Survival): void {
  const blockTicks = stats.pollutionTicksToAdmissionBlock;
  const detail =
    blockTicks !== null
      ? blockTicks === 0
        ? "new colonists blocked now"
        : `new colonists blocked in ${blockTicks} ticks`
      : stats.pollutionNetPerTick > 0
        ? `air worsening (+${stats.pollutionNetPerTick}/tick)`
        : stats.envQuality < ENV_QUALITY_ALERT_THRESHOLD
          ? "foul air"
          : "clean";
  parts.air.set(
    `${Math.round(stats.envQuality)} / 100`,
    stats.envQuality < ENV_QUALITY_ALERT_THRESHOLD ? "nova-value--danger" : "",
    detail,
    blockTicks !== null || stats.envQuality < ENV_QUALITY_ALERT_THRESHOLD
      ? "nova-value--danger"
      : stats.pollutionNetPerTick > 0
        ? "nova-value--warn"
        : "nova-muted",
  );
}

export function renderMaterials(stats: ColonyStats, parts: Materials): void {
  parts.wood.set(String(Math.floor(stats.resources.wood)));
  parts.stone.set(String(Math.floor(stats.resources.stone)));
  parts.planks.set(String(Math.floor(stats.resources.planks)));
  parts.tools.set(String(Math.floor(stats.resources.tools)));
}

export function renderMoney(stats: ColonyStats, parts: Money): void {
  parts.money.set(
    String(Math.floor(stats.resources.money)),
    "",
    `${stats.netMoneyPerTick >= 0 ? "+" : ""}${stats.netMoneyPerTick} / tick`,
    stats.netMoneyPerTick > 0
      ? "nova-value--ok"
      : stats.netMoneyPerTick < 0
        ? "nova-value--danger"
        : "nova-muted",
    `Money ${Math.floor(stats.resources.money)}. Revenue ${stats.revenuePerTick}/tick ` +
      `(taxes ${stats.taxesPerTick}, commerce ${stats.commercePerTick}) − upkeep ` +
      `${stats.maintenancePerTick}/tick (people ${stats.crowdingPerTick}, water ${stats.waterEmergencyCostPerTick}).`,
  );
}
