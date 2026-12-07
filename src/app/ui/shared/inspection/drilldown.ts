import type { ResourceContributors } from "@/application/queries/analysis.js";
import { row, staticNote } from "../../kit.js";
import {
  consumptionLine,
  drillDownHeader,
  noProducersLine,
  producerLine,
  producerStateLine,
} from "../../copy/inspection.js";

/**
 * The resource drill-down (Step163, out of `inspectionPanel.ts`): who produces
 * a stock and what the population consumes. Shares the right panel with the
 * building inspection — the latest selection wins, so it clears the element.
 */

export function renderDrillDown(element: HTMLElement, info: ResourceContributors): void {
  element.hidden = false;
  element.dataset.drilldown = info.resource;
  const header = document.createElement("div");
  header.textContent = drillDownHeader(info.resource);
  header.className = "nova-title";
  element.appendChild(header);
  element.appendChild(staticNote(consumptionLine(info.consumptionPerTick), "nova-note--mb"));
  if (info.producers.length === 0) {
    element.appendChild(staticNote(noProducersLine()));
    return;
  }
  for (const producer of info.producers) {
    const line = row("nova-row--between");
    const name = document.createElement("span");
    name.textContent = producerLine(producer);
    const stateSpan = document.createElement("span");
    stateSpan.textContent = producerStateLine(producer.active, producer.staffed);
    stateSpan.className = !producer.active
      ? "nova-muted"
      : producer.staffed
        ? "nova-value--ok"
        : "nova-value--warn";
    line.append(name, stateSpan);
    element.appendChild(line);
  }
}
