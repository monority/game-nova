import type { ColonyStats } from "@/application/queries/stats.js";
import type { ResourceForecast, SurvivalResource } from "@/application/queries/analysis.js";
import { ENV_QUALITY_ALERT_THRESHOLD } from "@/domain/environment/environment.js";
import { idleDetail, idleLine } from "../../copy/workforce.js";

/**
 * The player screen as data (Step163): every number, sentence, severity and
 * order the panel shows, computed without touching the DOM. The renderers in
 * `render.ts` only write this object down, so the thresholds a player reads
 * are testable in Node instead of only through a browser (299 decision
 * branches in `src/app/`, no unit test named one before this file).
 */

export interface FactView {
  value: string;
  /** Class for the value span; `""` is the normal colour. */
  valueModifier: string;
  /** The line under the fact; `null` hides it. */
  detail: string | null;
  detailModifier: string;
  /** Hover text, when the fact carries one. */
  title?: string;
}

export interface PeopleView {
  population: FactView;
  workers: FactView;
}

export interface SurvivalView {
  food: FactView;
  lean: FactView;
  water: FactView;
  air: FactView;
}

export interface MaterialsView {
  wood: string;
  stone: string;
  planks: string;
  tools: string;
}

interface PlayerView {
  clock: string;
  people: PeopleView;
  survival: SurvivalView;
  materials: MaterialsView;
  money: FactView;
}

/** Reserve status in the player's words, not the doctrine's. */
const RESERVE_DETAIL: Record<ColonyStats["foodReserveStatus"], string | null> = {
  deficit: "reserve in deficit",
  thin: "reserve thin",
  building: "reserve still building",
  funded: null,
  "storage-limited": "granary limits the reserve",
};

export function buildPlayerView(
  stats: ColonyStats,
  forecasts: ReadonlyMap<SurvivalResource, ResourceForecast>,
): PlayerView {
  return {
    clock: `${stats.seasonLabel} · ${stats.seasonTicksLeft} ticks left`,
    people: peopleView(stats),
    survival: survivalView(stats, forecasts),
    materials: {
      wood: String(Math.floor(stats.resources.wood)),
      stone: String(Math.floor(stats.resources.stone)),
      planks: String(Math.floor(stats.resources.planks)),
      tools: String(Math.floor(stats.resources.tools)),
    },
    money: moneyView(stats),
  };
}

function peopleView(stats: ColonyStats): PeopleView {
  const idleText = idleLine(stats);
  const workerDetail =
    idleText !== ""
      ? idleText
      : stats.spareWorkers > 0
        ? `${stats.spareWorkers} colonists without a post`
        : null;
  return {
    population: {
      value: `${stats.population} / ${stats.housingCapacity}`,
      valueModifier: "",
      detail: stats.population >= stats.housingCapacity ? "housing full — no new colonists" : null,
      detailModifier: "nova-value--warn",
    },
    workers: {
      value: `${stats.staffedWorkplaces} / ${stats.eligibleWorkplaces} staffed`,
      valueModifier: "",
      detail: workerDetail,
      detailModifier: idleText !== "" ? "nova-value--danger" : "nova-value--warn",
      title:
        idleDetail(stats) ||
        "Posts covered by a worker / posts in the colony. Every colonist can hold one post.",
    },
  };
}

function survivalView(
  stats: ColonyStats,
  forecasts: ReadonlyMap<SurvivalResource, ResourceForecast>,
): SurvivalView {
  const reserve = RESERVE_DETAIL[stats.foodReserveStatus];
  const pieces: string[] = [];
  const foodForecast = forecasts.get("food");
  if (foodForecast && foodForecast.ticksRemaining !== null) {
    pieces.push(
      foodForecast.ticksRemaining === 0
        ? "empty now"
        : `runs out in ${foodForecast.ticksRemaining} ticks`,
    );
  }
  if (reserve) pieces.push(reserve);

  return {
    food: {
      value: `${Math.floor(stats.resources.food)} / ${stats.foodCapacity}`,
      valueModifier: "",
      detail: pieces.length > 0 ? pieces.join(" · ") : null,
      detailModifier:
        stats.foodReserveStatus === "deficit" || stats.foodReserveStatus === "thin"
          ? "nova-value--danger"
          : "nova-value--warn",
    },
    lean: {
      value: stats.seasonLean ? "now" : `in ${stats.leanSeasonTicksAway} ticks`,
      valueModifier: stats.leanSeasonCovered ? "" : "nova-value--danger",
      detail: `${stats.leanSeasonShortfall} food ${stats.leanSeasonCovered ? "stored" : "short"}`,
      detailModifier: stats.leanSeasonCovered ? "nova-muted" : "nova-value--danger",
    },
    water: {
      value: `${Math.floor(stats.resources.water)} / ${stats.waterCapacity}`,
      valueModifier: "",
      detail: waterDetail(stats, forecasts.get("water")),
      detailModifier: "nova-value--danger",
    },
    air: airView(stats),
  };
}

function waterDetail(stats: ColonyStats, forecast: ResourceForecast | undefined): string | null {
  if (stats.waterCoveragePercent < 100) return `${stats.waterUnserved} colonists thirsty`;
  if (!forecast || forecast.ticksRemaining === null) return null;
  return forecast.ticksRemaining === 0 ? "tank empty" : `runs out in ${forecast.ticksRemaining} ticks`;
}

function airView(stats: ColonyStats): FactView {
  const blockTicks = stats.pollutionTicksToAdmissionBlock;
  const foul = stats.envQuality < ENV_QUALITY_ALERT_THRESHOLD;
  const detail =
    blockTicks !== null
      ? blockTicks === 0
        ? "new colonists blocked now"
        : `new colonists blocked in ${blockTicks} ticks`
      : stats.pollutionNetPerTick > 0
        ? `air worsening (+${stats.pollutionNetPerTick}/tick)`
        : foul
          ? "foul air"
          : "clean";
  return {
    value: `${Math.round(stats.envQuality)} / 100`,
    valueModifier: foul ? "nova-value--danger" : "",
    detail,
    detailModifier:
      blockTicks !== null || foul
        ? "nova-value--danger"
        : stats.pollutionNetPerTick > 0
          ? "nova-value--warn"
          : "nova-muted",
  };
}

function moneyView(stats: ColonyStats): FactView {
  const money = Math.floor(stats.resources.money);
  return {
    value: String(money),
    valueModifier: "",
    detail: `${stats.netMoneyPerTick >= 0 ? "+" : ""}${stats.netMoneyPerTick} / tick`,
    detailModifier:
      stats.netMoneyPerTick > 0
        ? "nova-value--ok"
        : stats.netMoneyPerTick < 0
          ? "nova-value--danger"
          : "nova-muted",
    title:
      `Money ${money}. Revenue ${stats.revenuePerTick}/tick ` +
      `(taxes ${stats.taxesPerTick}, commerce ${stats.commercePerTick}) − upkeep ` +
      `${stats.maintenancePerTick}/tick (people ${stats.crowdingPerTick}, water ${stats.waterEmergencyCostPerTick}).`,
  };
}
