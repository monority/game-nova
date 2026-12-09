import type { ColonyStats } from "@/application/queries/stats.js";
import type { ResourceForecast, SurvivalResource } from "@/application/queries/analysis.js";
import { ENV_QUALITY_ALERT_THRESHOLD } from "@/domain/environment/environment.js";
import type { SatisfactionPalier } from "@/domain/population/satisfaction.js";
import { idleDetail, idleLine } from "../../copy/workforce.js";
import {
  PLAYER_TITLE,
  RESERVE_DETAIL,
  SATISFACTION_PALIER_LABEL,
  airDetailLine,
  airValueLine,
  clockLine,
  forecastLine,
  housingFullLine,
  leanDetailLine,
  leanValueLine,
  moneyDetailLine,
  moneyTitleLine,
  ratioLine,
  satisfactionDetailLine,
  satisfactionValueLine,
  spareHandsLine,
  staffedLine,
  tankEmptyLine,
  thirstyLine,
} from "../../copy/player.js";

/**
 * The player screen as data (Step163): every number, sentence, severity and
 * order the panel shows, computed without touching the DOM. The renderers in
 * `render.ts` only write this object down, so the thresholds a player reads
 * are testable in Node instead of only through a browser (299 decision
 * branches in `src/app/`, no unit test named one before this file). The words
 * themselves live in `../copy/player.ts`.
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
  satisfaction: FactView;
  /** Width of the bar's fill, 0–100, and the band that colours it. */
  satisfactionBar: number;
  satisfactionBand: SatisfactionPalier;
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

export function buildPlayerView(
  stats: ColonyStats,
  forecasts: ReadonlyMap<SurvivalResource, ResourceForecast>,
): PlayerView {
  return {
    clock: clockLine(stats.seasonLabel, stats.seasonTicksLeft),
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
    idleText !== "" ? idleText : stats.spareWorkers > 0 ? spareHandsLine(stats.spareWorkers) : null;
  return {
    population: {
      value: ratioLine(stats.population, stats.housingCapacity),
      valueModifier: "",
      // Step167 : un village neuf n'a aucun lit — « couchages pleins » y serait
      // faux (0 lit plein) et illisible. La ligne n'existe que si des lits
      // existent et qu'ils sont tous pris.
      detail:
        stats.housingCapacity > 0 && stats.population >= stats.housingCapacity
          ? housingFullLine()
          : null,
      detailModifier: "nova-value--warn",
    },
    satisfaction: satisfactionView(stats),
    satisfactionBar: stats.satisfaction,
    satisfactionBand: stats.satisfactionPalier,
    workers: {
      value: staffedLine(stats.staffedWorkplaces, stats.eligibleWorkplaces),
      valueModifier: "",
      detail: workerDetail,
      detailModifier: idleText !== "" ? "nova-value--danger" : "nova-value--warn",
      title: idleDetail(stats) || PLAYER_TITLE.workers,
    },
  };
}

/**
 * The percentage, the band under it, and the two causes a player can act on:
 * the countdown before a colonist leaves, and how many have no roof. The bar
 * and the words read the SAME numbers the tick wrote (Step167 P3).
 */
function satisfactionView(stats: ColonyStats): FactView {
  const palier = stats.satisfactionPalier;
  const departure = stats.discontentTicksAway;
  return {
    value: satisfactionValueLine(stats.satisfaction, SATISFACTION_PALIER_LABEL[palier]),
    valueModifier:
      palier === "precaire" ? "nova-value--danger" : palier === "fragile" ? "nova-value--warn" : "",
    detail: satisfactionDetailLine({
      departure,
      homeless: Math.max(0, stats.population - stats.housingCapacity),
    }),
    detailModifier:
      palier === "precaire"
        ? "nova-value--danger"
        : palier === "fragile"
          ? "nova-value--warn"
          : "nova-muted",
  };
}

function survivalView(
  stats: ColonyStats,
  forecasts: ReadonlyMap<SurvivalResource, ResourceForecast>,
): SurvivalView {
  return {
    food: foodView(stats, forecasts.get("food")),
    lean: {
      value: leanValueLine(stats.seasonLean, stats.leanSeasonTicksAway),
      valueModifier: stats.leanSeasonCovered ? "" : "nova-value--danger",
      detail: leanDetailLine(stats.leanSeasonShortfall, stats.leanSeasonCovered),
      detailModifier: stats.leanSeasonCovered ? "nova-muted" : "nova-value--danger",
    },
    water: {
      value: ratioLine(Math.floor(stats.resources.water), stats.waterCapacity),
      valueModifier: "",
      detail: waterDetail(stats, forecasts.get("water")),
      detailModifier: "nova-value--danger",
    },
    air: airView(stats),
  };
}

function foodView(stats: ColonyStats, forecast: ResourceForecast | undefined): FactView {
  const pieces: string[] = [];
  if (forecast && forecast.ticksRemaining !== null) pieces.push(forecastLine(forecast.ticksRemaining));
  const reserve = RESERVE_DETAIL[stats.foodReserveStatus];
  if (reserve) pieces.push(reserve);
  return {
    value: ratioLine(Math.floor(stats.resources.food), stats.foodCapacity),
    valueModifier: "",
    detail: pieces.length > 0 ? pieces.join(" · ") : null,
    detailModifier:
      stats.foodReserveStatus === "deficit" || stats.foodReserveStatus === "thin"
        ? "nova-value--danger"
        : "nova-value--warn",
  };
}

function waterDetail(stats: ColonyStats, forecast: ResourceForecast | undefined): string | null {
  if (stats.waterCoveragePercent < 100) return thirstyLine(stats.waterUnserved);
  if (!forecast || forecast.ticksRemaining === null) return null;
  return forecast.ticksRemaining === 0 ? tankEmptyLine() : forecastLine(forecast.ticksRemaining);
}

function airView(stats: ColonyStats): FactView {
  const blockTicks = stats.pollutionTicksToAdmissionBlock;
  const foul = stats.envQuality < ENV_QUALITY_ALERT_THRESHOLD;
  return {
    value: airValueLine(Math.round(stats.envQuality)),
    valueModifier: foul ? "nova-value--danger" : "",
    detail: airDetailLine({ blockTicks, netPerTick: stats.pollutionNetPerTick, foul }),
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
    detail: moneyDetailLine(stats.netMoneyPerTick),
    detailModifier:
      stats.netMoneyPerTick > 0
        ? "nova-value--ok"
        : stats.netMoneyPerTick < 0
          ? "nova-value--danger"
          : "nova-muted",
    title: moneyTitleLine({
      money,
      revenue: stats.revenuePerTick,
      taxes: stats.taxesPerTick,
      commerce: stats.commercePerTick,
      maintenance: stats.maintenancePerTick,
      crowding: stats.crowdingPerTick,
      water: stats.waterEmergencyCostPerTick,
    }),
  };
}
