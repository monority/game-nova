import type { ColonyStats } from "@/application/queries/stats.js";
import type { ResourceForecast, SurvivalResource } from "@/application/queries/analysis.js";
import { ENV_QUALITY_ALERT_THRESHOLD } from "@/domain/environment/environment.js";
import { AIR_NEED_AGE } from "@/domain/population/needs.js";
import type { SatisfactionPalier } from "@/domain/population/satisfaction.js";
import { idleDetail, idleLine } from "../../copy/workforce.js";
import {
  PLAYER_TITLE,
  RESERVE_DETAIL,
  SATISFACTION_PALIER_LABEL,
  airDetailLine,
  airValueLine,
  forecastLine,
  housingFullLine,
  leanDetailLine,
  leanValueLine,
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
  /**
   * Step179 L6: a row that answers nothing yet is not shown at all. The
   * panel's rule is one line, one piece of information that exists — a
   * "0 / 0 occupés" on a colony with no post is a line of furniture.
   */
  hidden?: boolean;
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

interface PlayerView {
  people: PeopleView;
  survival: SurvivalView;
}

export function buildPlayerView(
  stats: ColonyStats,
  forecasts: ReadonlyMap<SurvivalResource, ResourceForecast>,
): PlayerView {
  return {
    people: peopleView(stats),
    survival: survivalView(stats, forecasts),
  };
}

function peopleView(stats: ColonyStats): PeopleView {
  const idleText = idleLine(stats);
  const workerDetail =
    idleText !== "" ? idleText : stats.spareWorkers > 0 ? spareHandsLine(stats.spareWorkers) : null;
  return {
    population: {
      // Step179 L6 : un village sans lit n'a pas de « 60 / 0 » à afficher — le
      // dénominateur n'existe pas encore. L'infobulle porte la définition.
      value:
        stats.housingCapacity > 0
          ? ratioLine(stats.population, stats.housingCapacity)
          : String(stats.population),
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
      // Step179 L6 : sans poste, « 0 / 0 occupés » ne dit rien.
      hidden: stats.eligibleWorkplaces === 0,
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
    // Step179 L6 : l'air n'entre dans la satisfaction qu'à partir de l'âge 2
    // (`AIR_NEED_AGE`) ; l'âge 1 ne montre pas une ligne qui ne pèse rien.
    hidden: stats.age < AIR_NEED_AGE,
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
