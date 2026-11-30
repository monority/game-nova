import type { ColonyStats } from "@/application/queries/stats.js";
import type { Alert, ResourceForecast, SurvivalResource } from "@/application/queries/analysis.js";
import { panel, sectionHeader, liveStatRow } from "./kit.js";
import { ENV_QUALITY_ALERT_THRESHOLD } from "@/domain/environment/environment.js";

/**
 * Stats + forecast + alerts panel: the single left column.
 * Tier2: built once, updated in place — updateStats writes only changed
 * text on persistent rows (no rebuild); forecast rows are persistent
 * <button>s keyed by resource; alerts rewrite only when their content
 * changes. refreshStats still calls updateStats → updateForecast →
 * setAlerts (order contract: rows, then forecast, then alerts).
 */

interface StatsPanel {
  element: HTMLDivElement;
  updateStats(stats: ColonyStats): void;
  updateForecast(forecasts: ResourceForecast[]): void;
  setAlerts(alerts: Alert[]): void;
  /** Durable first-move note for the empty opening (null hides it). */
  setStartHint(text: string | null): void;
}

export function createStatsPanel(callbacks: {
  onForecastRowClick(resource: SurvivalResource): void;
}): StatsPanel {
  const { element } = panel("stats");

  // Named rows keep updateStats independent of positional indices; the
  // literal order is the visual order (object insertion order is defined).
  const statRows = {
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
    // The list comes from the assignment's own "idle" verdict, grouped by
    // catalog name, so the panel never names a post the tick did staff.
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
  // Alerts come FIRST (D7, 2026-11-21): the panel scrolls at 60vh and the block
  // sat after every row, so the tool-bill warning was in the DOM and below the
  // fold — measured in the browser, it was reachable only by scrolling. A
  // warning that needs a scroll is not a warning; the rows read under it.
  const alertsSection = document.createElement("div");
  alertsSection.dataset.section = "alerts";
  alertsSection.className = "nova-alerts";
  alertsSection.hidden = true;
  element.appendChild(alertsSection);

  // The empty opening has no colony to read, so its first move is named here,
  // not only on the transient status line: the line is replaced by the first
  // placement, and the note must survive until a colonist exists.
  const startHint = document.createElement("div");
  startHint.className = "nova-note";
  startHint.hidden = true;
  element.appendChild(startHint);

  // Step119: where the tools go, on the row that holds the stock. The panel
  // cannot afford another permanent line (the audit measured `#stats` asking
  // 719 px for 404-500 px at 1024x640), so the law is stated where a player
  // already looks — and it says the one thing the numbers do not: nothing is
  // set aside, so a build can eat the bill.
  statRows.tools.element.title =
    "1 tool per staffed workplace every 20 ticks. Nothing is set aside: " +
    "buildings and house upgrades spend the same stock. One workshop batch makes 4 tools.";

  for (const row of Object.values(statRows)) element.appendChild(row.element);

  const forecastSection = document.createElement("div");
  forecastSection.dataset.section = "forecast";
  forecastSection.appendChild(sectionHeader("Forecast", true));
  element.appendChild(forecastSection);

  // forecast rows persist; click listeners attach once (no per-tick rebind)
  const forecastRows = new Map<SurvivalResource, {
    rowEl: HTMLButtonElement;
    label: HTMLSpanElement;
    value: HTMLSpanElement;
  }>();
  let lastAlertSignature = "";

  function updateStats(stats: ColonyStats): void {
    statRows.tick.set(String(stats.tick));
    // Short enough to stay on the row (Step075, seen in the browser):
    // "Winter · 3 ticks left · lean harvest (5 farms working)" ran past the
    // label column and wrapped under "Season", so the value and the label read
    // as one word. The harvest detail lives on the sub-row where it has room.
    statRows.season.set(
      `${stats.seasonLabel} · ${stats.seasonTicksLeft} ticks left`,
      stats.seasonLean ? "nova-value--warn" : "",
    );
    statRows.leanSeason.set(
      stats.seasonLean
        ? `${stats.leanSeasonShortfall} food · ${stats.workingFarms} farms`
        : `in ${stats.leanSeasonTicksAway} ticks · ${stats.leanSeasonShortfall} food`,
      stats.leanSeasonCovered ? "nova-value--ok" : "nova-value--danger",
    );
    statRows.population.set(`${stats.population} / ${stats.housingCapacity}`);
    statRows.workforce.set(`${stats.staffedWorkplaces} / ${stats.eligibleWorkplaces} staffed`);
    // Idle posts read as a short list ("2 Workshop · 1 Lumber camp"): the
    // value column is 156 px, so the names come from the catalog and nothing
    // is appended (Step095, same defect class as Step075).
    const idleText = stats.idleWorkplaces
      .map((idle) => `${idle.count} ${idle.name}`)
      .join(" · ");
    statRows.workforceIdle.set(
      idleText === "" ? "none" : idleText,
      idleText === "" ? "nova-value--ok" : "nova-value--warn",
    );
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

  function updateForecast(forecasts: ResourceForecast[]): void {
    const seen = new Set<SurvivalResource>();
    for (const f of forecasts) {
      seen.add(f.resource);
      const name = f.resource.charAt(0).toUpperCase() + f.resource.slice(1);
      const remaining = f.ticksRemaining !== null ? ` → ${f.ticksRemaining} ticks` : "";
      const labelText = `${name} +${f.productionPerTick}/-${f.consumptionPerTick} per tick`;
      // Step067: the real per-tick change (spoilage included), so a positive
      // balance next to a falling stock is never left unexplained.
      const netText = f.netPerTick >= 0 ? `+${f.netPerTick}` : String(f.netPerTick);
      const valueText = `stock ${Math.floor(f.stock)} · net ${netText}${remaining}`;
      // Step102: the cap countdown is the forecast's own number, so it is
      // written here, on the resource's sub-row in the rows above. Only the
      // resources that can actually reach a cap carry one.
      const fullRow =
        f.resource === "food" ? statRows.foodFull : f.resource === "water" ? statRows.waterFull : null;
      if (fullRow) {
        const ticks = f.ticksToFull;
        if (ticks === null || ticks <= 0) {
          fullRow.element.style.display = "none";
        } else {
          fullRow.element.style.display = "";
          fullRow.set(`${ticks} ticks`);
        }
      }
      // A deficit is the law's fixed point, not the tick's delta: a granary
      // one unit above zero can show net ≈ 0 while it is on its way down.
      const valueClass =
        f.netPerTick < 0 || f.reserve?.status === "deficit" ? "nova-value--danger" : "";

      let row = forecastRows.get(f.resource);
      if (!row) {
        const rowEl = document.createElement("button");
        rowEl.type = "button";
        rowEl.className = "nova-row nova-row--between nova-forecast-row";
        rowEl.title = "Click: show contributing buildings";
        rowEl.dataset.resource = f.resource;
        const label = document.createElement("span");
        const value = document.createElement("span");
        rowEl.append(label, value);
        rowEl.addEventListener("click", () => callbacks.onForecastRowClick(f.resource));
        forecastSection.appendChild(rowEl);
        row = { rowEl, label, value };
        forecastRows.set(f.resource, row);
      }
      if (row.label.textContent !== labelText) row.label.textContent = labelText;
      if (row.value.textContent !== valueText) row.value.textContent = valueText;
      if (row.value.className !== valueClass) row.value.className = valueClass;
    }
    for (const [resource, row] of forecastRows) {
      if (!seen.has(resource)) {
        row.rowEl.remove();
        forecastRows.delete(resource);
      }
    }
  }

  function setAlerts(alerts: Alert[]): void {
    // full-message signature: visual lines must track changing numbers;
    // identical content skips the rewrite entirely (common healthy case)
    const signature = alerts.map((a) => `${a.severity}:${a.message}`).join("\n");
    if (signature === lastAlertSignature) return;
    lastAlertSignature = signature;
    alertsSection.replaceChildren();
    for (const alert of alerts) {
      const line = document.createElement("div");
      line.textContent = alert.message;
      line.className =
        alert.severity === "warning" ? "nova-alert--warning" : "nova-alert--info";
      alertsSection.appendChild(line);
    }
    alertsSection.hidden = alerts.length === 0;
  }

  let lastStartHint: string | null = null;
  function setStartHint(text: string | null): void {
    if (text === lastStartHint) return;
    lastStartHint = text;
    startHint.textContent = text ?? "";
    startHint.hidden = text === null;
  }

  return { element, updateStats, updateForecast, setAlerts, setStartHint };
}
