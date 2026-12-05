import type { ColonyStats } from "@/application/queries/stats.js";
import { liveStatRow, type LiveStatRow } from "./../kit.js";
import { leanSeasonCopy, seasonCopy } from "../copy/season.js";
import { idleDetail, idleLine, workforceLine } from "../copy/workforce.js";
import { ENV_QUALITY_ALERT_THRESHOLD } from "@/domain/environment/environment.js";

/**
 * The cockpit's row table (Step153 P6, split out of `statsPanel.ts`): WHICH
 * numbers the panel shows, in which visual order, and what each one writes
 * from a `ColonyStats`. The panel keeps the shell — alerts, forecast, the
 * start note — so a decision about a number lives with the numbers and never
 * with the DOM assembly.
 *
 * Rows are named, not positional: the literal order below is the visual
 * order (object insertion order is defined) and `writeCockpitStats` reads
 * them by name, so inserting a line cannot shift a value onto its neighbour.
 */

/** The named rows, each a persistent node the panel appends in table order. */
export function cockpitRows() {
  return {
    tick: liveStatRow("Tick"),
    // Step070: the calendar is a rule the player must be able to see — the
    // lean season is why a full granary is a plan and not a waste.
    season: liveStatRow("Season"),
    // Step070: the season is only fair if it is announced — what it will cost
    // the granary, before it arrives, in units of food.
    leanSeason: liveStatRow("  lean season"),
    population: liveStatRow("Population"),
    // Step057 F5: the workforce ratio lives here permanently instead of
    // re-firing an alert every tick of a structural shortage.
    workforce: liveStatRow("Workforce"),
    // Step095: the ratio says there is a ceiling; this says where it bites.
    // The list comes from the assignment's own verdict, grouped by catalog
    // name and split by cause, so the panel never names a post the tick
    // staffed — and never hides why a vacant post is vacant (Step143).
    workforceIdle: liveStatRow("  idle"),
    money: liveStatRow("Money"),
    food: liveStatRow("Food"),
    // Step067: conservation and storage-cap losses are permanent rows (0
    // included): they explain why a positive balance does not raise the
    // stock, and a line that appears only sometimes reads as noise.
    // Step101 (owner request): the row names WHAT takes the food — a bare
    // "spoiled/tick" was arithmetic without a cause (audit F8).
    foodSpoilage: liveStatRow("  spoiled by damp/tick"),
    foodLost: liveStatRow("  lost to full granary/tick"),
    // Step102: the other half of the storage story — when the granary WILL
    // fill, so the waste is announced before the tick that starts it. Shown
    // only while there is a countdown: a permanent "—" would be noise.
    foodFull: liveStatRow("  full in"),
    // Step069: the reserve the production actually holds, in the doctrine's
    // own unit (ticks of consumption) with its state — the one line that says
    // whether the colony is funded, still building, thin or in deficit.
    foodReserve: liveStatRow("  reserve"),
    water: liveStatRow("Water"),
    // Step078: coverage answers "is anyone going thirsty", the gauge answers
    // "how long has this been going on" — two facts, two permanent rows.
    waterCoverage: liveStatRow("  coverage"),
    waterPressure: liveStatRow("  pressure"),
    waterFull: liveStatRow("  full in"),
    wood: liveStatRow("Wood"),
    stone: liveStatRow("Stone"),
    planks: liveStatRow("Planks"),
    // D7: the workshop's other product, and the one the workplaces spend.
    tools: liveStatRow("Tools"),
    // D7 legibility: the stock alone hides WHEN it is charged and how much
    // the stock cannot cover — the two facts that explain a falling plank line.
    nextBill: liveStatRow("  next bill"),
    // Step119: the gap says how many tools are missing; this says what a
    // missing tool DOES. Shown only while the gap is real, so a funded colony
    // never pays a row for it.
    nextBillUnpaid: liveStatRow("  if unpaid"),
    // Step119: the second bill on the same 20-tick clock. Stated apart because
    // it is paid apart, and impossible to fold into the workplace bill without
    // inventing a total the tick never charges.
    houseBill: liveStatRow("  house bill"),
    pollution: liveStatRow("Pollution"),
    emitted: liveStatRow("  emitted/tick"),
    absorbed: liveStatRow("  absorbed/tick"),
    admissionBlock: liveStatRow("  admission block"),
    envQuality: liveStatRow("Env quality"),
    revenue: liveStatRow("Revenue/tick"),
    taxes: liveStatRow("  taxes"),
    commerce: liveStatRow("  commerce"),
    maintenance: liveStatRow("Maintenance/tick"),
    // Step072: the people's upkeep, separate from the buildings' — the line
    // that explains why a big colony stops getting richer by itself.
    crowding: liveStatRow("  people"),
    // Step079: the emergency water bill sits with the other expenses, where the
    // money is read: how much, and on how many thirsty colonists (0 = inactive).
    waterBill: liveStatRow("  water"),
    net: liveStatRow("Net money/tick"),
  };
}

type CockpitRows = ReturnType<typeof cockpitRows>;

/** Write every row from the query — the only place a number becomes text. */
export function writeCockpitStats(statRows: CockpitRows, stats: ColonyStats): void {
  statRows.tick.set(String(stats.tick));
  // Short enough to stay on the row (Step075, seen in the browser):
  // "Winter · 3 ticks left · lean harvest (5 farms working)" ran past the
  // label column and wrapped under "Season", so the value and the label read
  // as one word. The harvest detail lives on the sub-row where it has room.
  statRows.season.set(seasonCopy(stats), stats.seasonLean ? "nova-value--warn" : "");
  // Step152: the copy lives in `ui/copy/` (the harvest names huts too).
  statRows.leanSeason.set(
    leanSeasonCopy(stats),
    stats.leanSeasonCovered ? "nova-value--ok" : "nova-value--danger",
  );
  statRows.population.set(`${stats.population} / ${stats.housingCapacity}`);
  statRows.workforce.set(workforceLine(stats));
  // Step143: the row names every vacant post, and its cause when the cause
  // is not "no workers" — a workshop skipped by the wood budget read
  // exactly like a shortage of colonists without it.
  const idleText = idleLine(stats);
  statRows.workforceIdle.set(
    idleText === "" ? "none" : idleText,
    idleText === "" ? "nova-value--ok" : "nova-value--warn",
  );
  statRows.workforceIdle.element.title = idleDetail(stats);
  statRows.money.set(String(Math.floor(stats.resources.money)));
  statRows.food.set(`${Math.floor(stats.resources.food)} / ${stats.foodCapacity}`);
  // losses read as "-N", and a plain 0 when nothing was lost (never "-0")
  statRows.foodSpoilage.set(stats.foodSpoilagePerTick === 0 ? "0" : `-${stats.foodSpoilagePerTick}`);
  statRows.foodLost.set(stats.foodLostPerTick === 0 ? "0" : `-${stats.foodLostPerTick}`);
  statRows.foodReserve.set(
    stats.foodReserveTicks === null
      ? "0 / 0 ticks"
      : `${stats.foodReserveTicks.toFixed(1)} / ${stats.foodReserveTargetTicks} ticks · ${stats.foodReserveStatus}`,
    stats.foodReserveStatus === "deficit" || stats.foodReserveStatus === "thin"
      ? "nova-value--danger"
      : "nova-value--ok",
  );
  statRows.water.set(`${Math.floor(stats.resources.water)} / ${stats.waterCapacity}`);
  statRows.waterCoverage.set(
    `${stats.waterCoveragePercent} %`,
    stats.waterCoveragePercent < 100 ? "nova-value--danger" : "nova-value--ok",
  );
  // Step081: at the maximum the counter is the departure clock the player is
  // waiting on — shown as the simulation's own number, never a re-derivation.
  statRows.waterPressure.set(
    stats.waterPressureLevel === "critical"
      ? `${stats.waterPressure} / 100 · ${stats.waterPressureLevel} · ${stats.waterCrisisTicks}/10`
      : `${stats.waterPressure} / 100 · ${stats.waterPressureLevel}`,
    stats.waterPressureLevel === "normal" ? "nova-value--ok" : "nova-value--danger",
  );
  statRows.wood.set(String(Math.floor(stats.resources.wood)));
  statRows.stone.set(String(Math.floor(stats.resources.stone)));
  statRows.planks.set(String(Math.floor(stats.resources.planks)));
  statRows.tools.set(String(Math.floor(stats.resources.tools)));
  // The rest itself lasts one tick (a lost tick, by design), so the row
  // states what stays readable between bills: the size, the deadline, and
  // the tools the stock cannot cover. Measured in the browser (2026-11-21):
  // the value column is 156 px wide, so "22 tools in 16 ticks · 14 short"
  // wrapped under the label (Step075's defect); this copy fits at 139 px.
  const billTicksAway = stats.toolBillTicksAway;
  statRows.nextBill.set(
    billTicksAway === null
      ? "—"
      : `${stats.toolBill} in ${billTicksAway} ticks${
          stats.toolBillShort > 0 ? ` · ${stats.toolBillShort} short` : ""
        }`,
    billTicksAway === null
      ? ""
      : stats.toolBillShort > 0
        ? "nova-value--danger"
        : "nova-value--ok",
  );
  // Step119: the consequence, in the same numbers the gap already shows (the
  // bill takes one tool per post, so one missing tool is one resting post).
  // Only while it can happen: a row that always says "none" is noise.
  const billUnpaid = billTicksAway !== null && stats.toolBillShort > 0;
  statRows.nextBillUnpaid.element.style.display = billUnpaid ? "" : "none";
  if (billUnpaid) {
    statRows.nextBillUnpaid.set(
      `${stats.toolBillShort} ${stats.toolBillShort === 1 ? "post rests" : "posts rest"} for 1 tick`,
      "nova-value--danger",
    );
  }
  // Step119: the houses' own bill, same clock, paid after the workplaces.
  statRows.houseBill.element.style.display = stats.residenceToolBill > 0 ? "" : "none";
  if (stats.residenceToolBill > 0) {
    // Danger only when the ONE stock cannot pay both bills: the houses are
    // charged after the workplaces, so a short stock here is a fact, not a
    // consequence the shipped law applies yet (plan E).
    const bothBills = stats.toolBill + stats.residenceToolBill;
    statRows.houseBill.set(
      `${stats.residenceToolBill} ${stats.residenceToolBill === 1 ? "tool" : "tools"}, same tick`,
      Math.floor(stats.resources.tools) < bothBills ? "nova-value--danger" : "nova-value--ok",
    );
  }
  statRows.pollution.set(
    `${Math.round(stats.pollution)} · net ${stats.pollutionNetPerTick >= 0 ? "+" : ""}${stats.pollutionNetPerTick}/tick`,
    stats.pollutionNetPerTick > 0 ? "nova-value--danger" : "nova-value--ok",
  );
  statRows.emitted.set(String(stats.pollutionEmissionsPerTick));
  statRows.absorbed.set(String(stats.pollutionAbsorptionPerTick));
  // Step056 F1: the consequence has a countdown, not just a stock.
  const blockTicks = stats.pollutionTicksToAdmissionBlock;
  statRows.admissionBlock.set(
    blockTicks === null ? "—" : blockTicks === 0 ? "blocked now" : `in ${blockTicks} ticks`,
    blockTicks === null ? "" : "nova-value--danger",
  );
  statRows.envQuality.set(
    String(Math.round(stats.envQuality)),
    stats.envQuality < ENV_QUALITY_ALERT_THRESHOLD ? "nova-value--danger" : "nova-value--ok",
  );
  statRows.revenue.set(String(stats.revenuePerTick));
  statRows.taxes.set(String(stats.taxesPerTick));
  statRows.commerce.set(String(stats.commercePerTick));
  statRows.maintenance.set(String(stats.maintenancePerTick));
  statRows.crowding.set(String(stats.crowdingPerTick));
  statRows.waterBill.set(
    stats.waterEmergencyCostPerTick === 0
      ? "0 · inactive"
      : `${stats.waterEmergencyCostPerTick}/tick · ${stats.waterUnserved} unserved`,
    stats.waterEmergencyCostPerTick > 0 ? "nova-value--danger" : "nova-value--ok",
  );
  statRows.net.set(
    String(stats.netMoneyPerTick),
    stats.netMoneyPerTick >= 0 ? "nova-value--ok" : "nova-value--danger",
  );
}

/** The row that carries a resource's cap countdown, or null when it has none. */
export function capRowFor(statRows: CockpitRows, resource: "food" | "water"): LiveStatRow {
  return resource === "food" ? statRows.foodFull : statRows.waterFull;
}
