import type { ResourceForecast, SurvivalResource } from "@/application/queries/analysis.js";
import type { LiveStatRow } from "./../kit.js";
import { forecastRowLine, forecastRowTitle, forecastStockLine } from "../copy/forecast.js";

/**
 * The cockpit's forecast list (Step153 P6, split out of `statsPanel.ts`): one
 * persistent `<button>` per resource, created on first sight and removed when
 * the resource leaves the forecast. The rows are never rebuilt, so a click
 * listener is attached once, next to nothing is written on a healthy tick, and
 * the "full in" countdown is written on the resource's own sub-row above.
 */

interface ForecastBlock {
  update(forecasts: ResourceForecast[]): void;
}

/** One resource's persistent row: the button and the two spans written into it. */
interface ForecastRow {
  rowEl: HTMLButtonElement;
  label: HTMLSpanElement;
  value: HTMLSpanElement;
}

/**
 * Everything a row says, from the forecast alone: the served amount, the real
 * per-tick change, the countdown, the cap countdown on the sub-row above and
 * the danger colour a deficit takes.
 */
function writeForecastRow(
  row: ForecastRow,
  forecast: ResourceForecast,
  fullRow: LiveStatRow | null,
): void {
  const name = forecast.resource.charAt(0).toUpperCase() + forecast.resource.slice(1);
  const left = forecast.ticksRemaining;
  const remaining = left !== null ? ` → ${left} ticks` : "";
  const labelText = forecastRowLine(name, forecast.productionPerTick, forecast.consumptionPerTick);
  // Step067: the real per-tick change (spoilage included), so a positive
  // balance next to a falling stock is never left unexplained.
  const netText =
    forecast.netPerTick >= 0 ? `+${forecast.netPerTick}` : String(forecast.netPerTick);
  const valueText = forecastStockLine(Math.floor(forecast.stock), netText, remaining);
  // Step102: the cap countdown is the forecast's own number, so it is written
  // here, on the resource's sub-row in the rows above. Only the resources that
  // can actually reach a cap carry one.
  if (fullRow) {
    const ticks = forecast.ticksToFull;
    if (ticks === null || ticks <= 0) {
      fullRow.element.style.display = "none";
    } else {
      fullRow.element.style.display = "";
      fullRow.set(`${ticks} ticks`);
    }
  }
  // A deficit is the law's fixed point, not the tick's delta: a granary one
  // unit above zero can show net ≈ 0 while it is on its way down.
  const valueClass =
    forecast.netPerTick < 0 || forecast.reserve?.status === "deficit" ? "nova-value--danger" : "";
  if (row.label.textContent !== labelText) row.label.textContent = labelText;
  if (row.value.textContent !== valueText) row.value.textContent = valueText;
  if (row.value.className !== valueClass) row.value.className = valueClass;
}

export function createForecastBlock(deps: {
  section: HTMLElement;
  onRowClick(resource: SurvivalResource): void;
  /** The row carrying a resource's cap countdown, or null when it has none. */
  capRowOf(resource: SurvivalResource): LiveStatRow | null;
}): ForecastBlock {
  const rows = new Map<SurvivalResource, ForecastRow>();

  /** Create the row on first sight, so its click listener is attached once. */
  function registerRow(resource: SurvivalResource): ForecastRow {
    const rowEl = document.createElement("button");
    rowEl.type = "button";
    rowEl.className = "nova-row nova-row--between nova-forecast-row";
    rowEl.title = forecastRowTitle();
    rowEl.dataset.resource = resource;
    const label = document.createElement("span");
    const value = document.createElement("span");
    rowEl.append(label, value);
    rowEl.addEventListener("click", () => deps.onRowClick(resource));
    deps.section.appendChild(rowEl);
    const row = { rowEl, label, value };
    rows.set(resource, row);
    return row;
  }

  function update(forecasts: ResourceForecast[]): void {
    const seen = new Set<SurvivalResource>();
    for (const forecast of forecasts) {
      seen.add(forecast.resource);
      const row = rows.get(forecast.resource) ?? registerRow(forecast.resource);
      writeForecastRow(row, forecast, deps.capRowOf(forecast.resource));
    }
    for (const [resource, row] of rows) {
      if (!seen.has(resource)) {
        row.rowEl.remove();
        rows.delete(resource);
      }
    }
  }

  return { update };
}
