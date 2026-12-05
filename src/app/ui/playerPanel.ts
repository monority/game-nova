import type { ColonyStats } from "@/application/queries/stats.js";
import type { Alert, ResourceForecast, SurvivalResource } from "@/application/queries/analysis.js";
import { ENV_QUALITY_ALERT_THRESHOLD } from "@/domain/environment/environment.js";
import { panel, sectionHeader } from "./kit.js";
import { factRow, materialCell } from "./shared/facts.js";
import { idleDetail, idleLine } from "./copy/workforce.js";

/**
 * Player screen: the only numbers a colonist-settler needs, grouped by the
 * questions they answer — when is it, are the people housed and working, can
 * they eat and drink, is the air breathable, what can I build with, is the
 * money rising. Everything else (tool bills, tax split, per-tick emissions,
 * admission countdown) belongs to the cockpit and stays there.
 *
 * The list is exhaustive by construction: this panel only renders the facts
 * written below, so a new cockpit row can never leak into the player screen.
 */

interface PlayerPanel {
  element: HTMLDivElement;
  updateStats(stats: ColonyStats): void;
  updateForecast(forecasts: ResourceForecast[]): void;
  setAlerts(alerts: Alert[]): void;
  setStartHint(text: string | null): void;
}

/** Reserve status in the player's words, not the doctrine's. */
const RESERVE_DETAIL: Record<ColonyStats["foodReserveStatus"], string | null> = {
  deficit: "reserve in deficit",
  thin: "reserve thin",
  building: "reserve still building",
  funded: null,
  "storage-limited": "granary limits the reserve",
};

export function createPlayerPanel(callbacks: { onShowCockpit(): void }): PlayerPanel {
  const { element } = panel("player");

  const clock = document.createElement("div");
  clock.className = "nova-player-clock";
  clock.title = "Season and ticks left before the next one.";
  element.appendChild(clock);

  // Alerts first: a warning below the fold is not a warning (D7, Step075).
  const alertsSection = document.createElement("div");
  alertsSection.dataset.section = "alerts";
  alertsSection.className = "nova-alerts";
  alertsSection.hidden = true;
  element.appendChild(alertsSection);

  const startHint = document.createElement("div");
  startHint.className = "nova-note";
  startHint.hidden = true;
  element.appendChild(startHint);

  element.appendChild(sectionHeader("People"));
  const population = factRow("Population");
  population.element.title =
    "Colonists / beds. A new colonist arrives only while a bed, food and water are available.";
  const workers = factRow("Workers");
  element.append(population.element, population.detailElement);
  element.append(workers.element, workers.detailElement);

  element.appendChild(sectionHeader("Survival", true));
  const food = factRow("Food");
  food.element.title = "Food stored / granary capacity. One colonist eats 1 food per tick.";
  const lean = factRow("Lean season");
  lean.element.title =
    "The lean season thins the harvest: farms stop as far as the granary pays. This line announces what it will cost, in food, before it arrives.";
  const water = factRow("Water");
  water.element.title = "Water stored / tank capacity. One colonist drinks 1 water per tick.";
  const air = factRow("Air");
  air.element.title = "Air quality (0–100). Below 50, no new colonists arrive. Parks clean it.";
  element.append(food.element, food.detailElement);
  element.append(lean.element, lean.detailElement);
  element.append(water.element, water.detailElement);
  element.append(air.element, air.detailElement);

  element.appendChild(sectionHeader("Materials", true));
  const materials = document.createElement("div");
  materials.className = "nova-player-grid";
  const wood = materialCell("Wood", "Wood is cut by lumber camps and turned into planks by workshops.");
  const stone = materialCell("Stone", "Stone is quarried by quarries and spent on advanced buildings.");
  const planks = materialCell("Planks", "Planks pay for almost every construction.");
  const tools = materialCell(
    "Tools",
    "Tools are spent on building and on the workplaces' bill. One workshop batch makes 4.",
  );
  materials.append(wood.element, stone.element, planks.element, tools.element);
  element.appendChild(materials);

  element.appendChild(sectionHeader("Money", true));
  const money = factRow("Money");
  money.element.title =
    "Treasury. Revenue is taxes and commerce; upkeep is buildings and people. The treasury never goes below zero.";
  element.append(money.element, money.detailElement);

  const cockpitButton = document.createElement("button");
  cockpitButton.type = "button";
  cockpitButton.className = "nova-btn nova-player-toggle";
  cockpitButton.dataset.action = "view-full";
  cockpitButton.textContent = "Show all numbers";
  cockpitButton.title = "The full cockpit: tool bills, tax split, emissions, admission countdown.";
  cockpitButton.addEventListener("click", () => callbacks.onShowCockpit());
  element.appendChild(cockpitButton);

  let lastStats: ColonyStats | null = null;
  let forecasts = new Map<SurvivalResource, ResourceForecast>();
  let lastAlertSignature = "";
  let lastStartHint: string | null = null;

  function render(): void {
    const stats = lastStats;
    if (!stats) return;

    clock.textContent = `${stats.seasonLabel} · ${stats.seasonTicksLeft} ticks left`;

    population.set(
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
    workers.set(
      `${stats.staffedWorkplaces} / ${stats.eligibleWorkplaces} staffed`,
      "",
      workerDetail,
      idleText !== "" ? "nova-value--danger" : "nova-value--warn",
      idleDetail(stats) ||
        "Posts covered by a worker / posts in the colony. Every colonist can hold one post.",
    );

    const foodForecast = forecasts.get("food");
    const reserve = RESERVE_DETAIL[stats.foodReserveStatus];
    const foodPieces: string[] = [];
    if (foodForecast && foodForecast.ticksRemaining !== null) {
      foodPieces.push(
        foodForecast.ticksRemaining === 0
          ? "empty now"
          : `runs out in ${foodForecast.ticksRemaining} ticks`,
      );
    }
    if (reserve) foodPieces.push(reserve);
    const foodDetail = foodPieces.length > 0 ? foodPieces.join(" · ") : null;
    food.set(
      `${Math.floor(stats.resources.food)} / ${stats.foodCapacity}`,
      "",
      foodDetail,
      stats.foodReserveStatus === "deficit" || stats.foodReserveStatus === "thin"
        ? "nova-value--danger"
        : "nova-value--warn",
    );

    lean.set(
      stats.seasonLean ? "now" : `in ${stats.leanSeasonTicksAway} ticks`,
      stats.leanSeasonCovered ? "" : "nova-value--danger",
      `${stats.leanSeasonShortfall} food ${stats.leanSeasonCovered ? "stored" : "short"}`,
      stats.leanSeasonCovered ? "nova-muted" : "nova-value--danger",
    );

    const waterForecast = forecasts.get("water");
    water.set(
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

    const blockTicks = stats.pollutionTicksToAdmissionBlock;
    const airDetail =
      blockTicks !== null
        ? blockTicks === 0
          ? "new colonists blocked now"
          : `new colonists blocked in ${blockTicks} ticks`
        : stats.pollutionNetPerTick > 0
          ? `air worsening (+${stats.pollutionNetPerTick}/tick)`
          : stats.envQuality < ENV_QUALITY_ALERT_THRESHOLD
            ? "foul air"
            : "clean";
    air.set(
      `${Math.round(stats.envQuality)} / 100`,
      stats.envQuality < ENV_QUALITY_ALERT_THRESHOLD ? "nova-value--danger" : "",
      airDetail,
      blockTicks !== null || stats.envQuality < ENV_QUALITY_ALERT_THRESHOLD
        ? "nova-value--danger"
        : stats.pollutionNetPerTick > 0
          ? "nova-value--warn"
          : "nova-muted",
    );

    wood.set(String(Math.floor(stats.resources.wood)));
    stone.set(String(Math.floor(stats.resources.stone)));
    planks.set(String(Math.floor(stats.resources.planks)));
    tools.set(String(Math.floor(stats.resources.tools)));

    money.set(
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

  function updateStats(stats: ColonyStats): void {
    lastStats = stats;
    render();
  }

  function updateForecast(next: ResourceForecast[]): void {
    forecasts = new Map(next.map((forecast) => [forecast.resource, forecast]));
    render();
  }

  function setAlerts(alerts: Alert[]): void {
    const signature = alerts.map((alert) => `${alert.severity}:${alert.message}`).join("\n");
    if (signature === lastAlertSignature) return;
    lastAlertSignature = signature;
    alertsSection.replaceChildren();
    for (const alert of alerts) {
      const line = document.createElement("div");
      line.textContent = alert.message;
      line.className = alert.severity === "warning" ? "nova-alert--warning" : "nova-alert--info";
      alertsSection.appendChild(line);
    }
    alertsSection.hidden = alerts.length === 0;
  }

  function setStartHint(text: string | null): void {
    if (text === lastStartHint) return;
    lastStartHint = text;
    startHint.textContent = text ?? "";
    startHint.hidden = text === null;
  }

  return { element, updateStats, updateForecast, setAlerts, setStartHint };
}
