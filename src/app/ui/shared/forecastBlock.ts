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

export function createForecastBlock(deps: {
  section: HTMLElement;
  onRowClick(resource: SurvivalResource): void;
  /** The row carrying a resource's cap countdown, or null when it has none. */
  capRowOf(resource: SurvivalResource): LiveStatRow | null;
}): ForecastBlock {
  const rows = new Map<
    SurvivalResource,
    { rowEl: HTMLButtonElement; label: HTMLSpanElement; value: HTMLSpanElement }
  >();

  function update(forecasts: ResourceForecast[]): void {
    const seen = new Set<SurvivalResource>();
    for (const f of forecasts) {
      seen.add(f.resource);
      const name = f.resource.charAt(0).toUpperCase() + f.resource.slice(1);
      const remaining = f.ticksRemaining !== null ? ` → ${f.ticksRemaining} ticks` : "";
      const labelText = forecastRowLine(name, f.productionPerTick, f.consumptionPerTick);
      // Step067: the real per-tick change (spoilage included), so a positive
      // balance next to a falling stock is never left unexplained.
      const netText = f.netPerTick >= 0 ? `+${f.netPerTick}` : String(f.netPerTick);
      const valueText = forecastStockLine(Math.floor(f.stock), netText, remaining);
      // Step102: the cap countdown is the forecast's own number, so it is
      // written here, on the resource's sub-row in the rows above. Only the
      // resources that can actually reach a cap carry one.
      const fullRow = deps.capRowOf(f.resource);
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

      let row = rows.get(f.resource);
      if (!row) {
        const rowEl = document.createElement("button");
        rowEl.type = "button";
        rowEl.className = "nova-row nova-row--between nova-forecast-row";
        rowEl.title = forecastRowTitle();
        rowEl.dataset.resource = f.resource;
        const label = document.createElement("span");
        const value = document.createElement("span");
        rowEl.append(label, value);
        rowEl.addEventListener("click", () => deps.onRowClick(f.resource));
        deps.section.appendChild(rowEl);
        row = { rowEl, label, value };
        rows.set(f.resource, row);
      }
      if (row.label.textContent !== labelText) row.label.textContent = labelText;
      if (row.value.textContent !== valueText) row.value.textContent = valueText;
      if (row.value.className !== valueClass) row.value.className = valueClass;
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
