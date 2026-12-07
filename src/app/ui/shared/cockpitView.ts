import type { ColonyStats } from "@/application/queries/stats.js";
import { ENV_QUALITY_ALERT_THRESHOLD } from "@/domain/environment/environment.js";
import { leanSeasonCopy, seasonCopy } from "../copy/season.js";
import { pressureLevelLabel } from "@/content/water.js";
import { RESERVE_DETAIL } from "../copy/player.js";
import { idleDetail, idleLine, workforceLine } from "../copy/workforce.js";
import {
  COCKPIT_EMPTY,
  admissionBlockLine,
  houseBillLine,
  nothingIdleLine,
  percentLine,
  pollutionLine,
  pressureLine,
  ratioLine,
  reserveLine,
  restingPostsLine,
  toolBillLine,
  waterBillLine,
} from "../copy/cockpit.js";

/**
 * The cockpit's numbers as data (Step163): every row's text, colour, hover and
 * visibility, decided without touching the DOM. `cockpitRows.ts` keeps the
 * nodes and applies this; the row order and the row names stay there, because
 * order is layout. Moving the decisions here is what makes the 40 rows
 * testable in Node — the panel that shows them is a browser.
 */

export const COCKPIT_KEYS = [
  "tick",
  "season",
  "leanSeason",
  "population",
  "workforce",
  "workforceIdle",
  "money",
  "food",
  "foodSpoilage",
  "foodLost",
  "foodFull",
  "foodReserve",
  "water",
  "waterCoverage",
  "waterPressure",
  "waterFull",
  "wood",
  "stone",
  "planks",
  "tools",
  "nextBill",
  "nextBillUnpaid",
  "houseBill",
  "pollution",
  "emitted",
  "absorbed",
  "admissionBlock",
  "envQuality",
  "revenue",
  "taxes",
  "commerce",
  "maintenance",
  "crowding",
  "waterBill",
  "net",
] as const;

export type CockpitRowKey = (typeof COCKPIT_KEYS)[number];
/** The two cap-countdown rows are written by the panel from the forecast. */
export type CockpitWrittenKey = Exclude<CockpitRowKey, "foodFull" | "waterFull">;

interface CockpitRowView {
  text: string;
  modifier?: string;
  /** Hover text, when the row carries one. */
  title?: string;
  /** `false` hides the row; absent leaves its visibility alone. */
  display?: boolean;
}

export function buildCockpitView(stats: ColonyStats): Record<CockpitWrittenKey, CockpitRowView> {
  return {
    ...scheduleRows(stats),
    ...peopleRows(stats),
    ...stockRows(stats),
    ...billRows(stats),
    ...airRows(stats),
    ...moneyRows(stats),
  };
}

function scheduleRows(stats: ColonyStats) {
  return {
    tick: { text: String(stats.tick) },
    // Short enough to stay on the row (Step075, seen in the browser):
    // "Winter · 3 ticks left · lean harvest (5 farms working)" ran past the
    // label column and wrapped under "Season". The harvest detail is a sub-row.
    season: {
      text: seasonCopy(stats),
      modifier: stats.seasonLean ? "nova-value--warn" : "",
    },
    leanSeason: {
      text: leanSeasonCopy(stats),
      modifier: stats.leanSeasonCovered ? "nova-value--ok" : "nova-value--danger",
    },
  };
}

function peopleRows(stats: ColonyStats) {
  const idleText = idleLine(stats);
  return {
    population: { text: ratioLine(stats.population, stats.housingCapacity) },
    workforce: { text: workforceLine(stats) },
    workforceIdle: {
      text: idleText === "" ? nothingIdleLine() : idleText,
      modifier: idleText === "" ? "nova-value--ok" : "nova-value--warn",
      title: idleDetail(stats),
    },
  };
}

function stockRows(stats: ColonyStats) {
  const reserveThin = stats.foodReserveStatus === "deficit" || stats.foodReserveStatus === "thin";
  return {
    money: { text: String(Math.floor(stats.resources.money)) },
    food: { text: ratioLine(Math.floor(stats.resources.food), stats.foodCapacity) },
    // Losses read as "-N", and a plain 0 when nothing was lost (never "-0").
    foodSpoilage: {
      text: stats.foodSpoilagePerTick === 0 ? "0" : `-${stats.foodSpoilagePerTick}`,
    },
    foodLost: { text: stats.foodLostPerTick === 0 ? "0" : `-${stats.foodLostPerTick}` },
    foodReserve: {
      text: reserveLine(
        stats.foodReserveTicks,
        stats.foodReserveTargetTicks,
        // The player screen already words this status (RESERVE_DETAIL); the
        // cockpit printed the query's code, so one screen said "thin" under a
        // French label.
        RESERVE_DETAIL[stats.foodReserveStatus] ?? "",
      ),
      modifier: reserveThin ? "nova-value--danger" : "nova-value--ok",
    },
    water: { text: ratioLine(Math.floor(stats.resources.water), stats.waterCapacity) },
    waterCoverage: {
      text: percentLine(stats.waterCoveragePercent),
      modifier: stats.waterCoveragePercent < 100 ? "nova-value--danger" : "nova-value--ok",
    },
    // Step081: at the maximum the counter is the departure clock the player is
    // waiting on — shown as the simulation's own number, never re-derived.
    waterPressure: {
      text: pressureLine(
        stats.waterPressure,
        pressureLevelLabel(stats.waterPressureLevel),
        stats.waterPressureLevel === "critical" ? stats.waterCrisisTicks : null,
      ),
      modifier: stats.waterPressureLevel === "normal" ? "nova-value--ok" : "nova-value--danger",
    },
    wood: { text: String(Math.floor(stats.resources.wood)) },
    stone: { text: String(Math.floor(stats.resources.stone)) },
    planks: { text: String(Math.floor(stats.resources.planks)) },
    tools: { text: String(Math.floor(stats.resources.tools)) },
  };
}

function billRows(stats: ColonyStats) {
  const billTicksAway = stats.toolBillTicksAway;
  const billShort = stats.toolBillShort;
  const bothBills = stats.toolBill + stats.residenceToolBill;
  return {
    // The rest lasts one tick, so the row states what stays readable between
    // bills: the size, the deadline, and the tools the stock cannot cover.
    nextBill: {
      text:
        billTicksAway === null
          ? COCKPIT_EMPTY
          : toolBillLine(stats.toolBill, billTicksAway, billShort),
      modifier:
        billTicksAway === null ? "" : billShort > 0 ? "nova-value--danger" : "nova-value--ok",
    },
    // The consequence, in the same numbers the gap already shows (one missing
    // tool is one resting post). Only while it can happen.
    nextBillUnpaid: {
      text: restingPostsLine(billShort),
      modifier: "nova-value--danger",
      display: billTicksAway !== null && billShort > 0,
    },
    // The houses' own bill, same clock, paid after the workplaces. Danger only
    // when the ONE stock cannot pay both.
    houseBill: {
      text: houseBillLine(stats.residenceToolBill),
      modifier: Math.floor(stats.resources.tools) < bothBills ? "nova-value--danger" : "nova-value--ok",
      display: stats.residenceToolBill > 0,
    },
  };
}

function airRows(stats: ColonyStats) {
  return {
    pollution: {
      text: pollutionLine(Math.round(stats.pollution), stats.pollutionNetPerTick),
      modifier: stats.pollutionNetPerTick > 0 ? "nova-value--danger" : "nova-value--ok",
    },
    emitted: { text: String(stats.pollutionEmissionsPerTick) },
    absorbed: { text: String(stats.pollutionAbsorptionPerTick) },
    admissionBlock: {
      text: admissionBlockLine(stats.pollutionTicksToAdmissionBlock),
      modifier: stats.pollutionTicksToAdmissionBlock === null ? "" : "nova-value--danger",
    },
    envQuality: {
      text: String(Math.round(stats.envQuality)),
      modifier:
        stats.envQuality < ENV_QUALITY_ALERT_THRESHOLD ? "nova-value--danger" : "nova-value--ok",
    },
  };
}

function moneyRows(stats: ColonyStats) {
  return {
    revenue: { text: String(stats.revenuePerTick) },
    taxes: { text: String(stats.taxesPerTick) },
    commerce: { text: String(stats.commercePerTick) },
    maintenance: { text: String(stats.maintenancePerTick) },
    crowding: { text: String(stats.crowdingPerTick) },
    waterBill: {
      text: waterBillLine(stats.waterEmergencyCostPerTick, stats.waterUnserved),
      modifier: stats.waterEmergencyCostPerTick > 0 ? "nova-value--danger" : "nova-value--ok",
    },
    net: {
      text: String(stats.netMoneyPerTick),
      modifier: stats.netMoneyPerTick >= 0 ? "nova-value--ok" : "nova-value--danger",
    },
  };
}
