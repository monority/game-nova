import { resourceIcon, type ResourceKind } from "./icons.js";

/**
 * The two player-screen widgets (Step153 split out of `playerPanel.ts`): a fact
 * with its optional detail line, and a compact material cell. Pure DOM, no game
 * reading — the panel decides what the numbers are, these decide how a fact
 * diffs against the DOM so a per-tick refresh writes only what changed.
 */

/** One fact: a label, a value, and a detail line shown only when it matters. */
export interface FactRow {
  element: HTMLDivElement;
  detailElement: HTMLDivElement;
  set(
    value: string,
    valueClass?: string,
    detail?: string | null,
    detailClass?: string,
    title?: string,
  ): void;
}

export function factRow(label: string): FactRow {
  const element = document.createElement("div");
  element.className = "nova-row nova-row--between";
  const labelSpan = document.createElement("span");
  labelSpan.textContent = label;
  const valueSpan = document.createElement("span");
  element.append(labelSpan, valueSpan);

  const detailElement = document.createElement("div");
  detailElement.className = "nova-player-detail nova-muted";
  detailElement.hidden = true;

  let lastValue: string | null = null;
  let lastValueClass: string | null = null;
  let lastDetailKey: string | null = null;
  let lastTitle: string | null = null;

  return {
    element,
    detailElement,
    set(value, valueClass = "", detail = null, detailClass = "nova-muted", title) {
      if (value !== lastValue) {
        valueSpan.textContent = value;
        lastValue = value;
      }
      if (valueClass !== lastValueClass) {
        valueSpan.className = valueClass;
        lastValueClass = valueClass;
      }
      // Details are the player-facing half of a fact: absent while healthy,
      // named the moment it changes a decision (Step144).
      const detailKey = detail === null ? null : `${detailClass}\u0000${detail}`;
      if (detailKey !== lastDetailKey) {
        detailElement.textContent = detail ?? "";
        detailElement.className = [
          "nova-player-detail",
          detail === null ? "nova-muted" : detailClass,
        ].join(" ");
        detailElement.hidden = detail === null;
        lastDetailKey = detailKey;
      }
      if (title !== lastTitle) {
        element.title = title ?? "";
        lastTitle = title ?? "";
      }
    },
  };
}

/**
 * Compact material cell: icon and label left, value right, two cells per row.
 * The icon is the SAME one the palette prints on a price (Step177): a stock
 * and its cost are read with one glance instead of two vocabularies.
 */
export function materialCell(
  label: string,
  title: string,
  kind: ResourceKind,
): {
  element: HTMLDivElement;
  set(value: string): void;
} {
  const element = document.createElement("div");
  element.className = "nova-player-cell";
  element.title = title;
  const key = document.createElement("span");
  key.className = "nova-player-key";
  key.append(resourceIcon(kind), document.createTextNode(label));
  const value = document.createElement("span");
  element.append(key, value);
  let last: string | null = null;
  return {
    element,
    set(next: string): void {
      if (next === last) return;
      value.textContent = next;
      last = next;
    },
  };
}
