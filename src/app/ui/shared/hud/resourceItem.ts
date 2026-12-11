import { resourceIcon, type ResourceKind } from "../icons.js";
import type { ResourceView } from "./resourceView.js";

/**
 * Une ressource du bandeau (Step178) : icône, nom, valeur, jauge éventuelle.
 * Le nœud est construit une fois ; `set` n'écrit que ce qui a changé, comme le
 * reste du HUD (un tick ne doit pas reconstruire le bandeau).
 */

interface ResourceItem {
  element: HTMLDivElement;
  set(view: ResourceView): void;
}

interface Nodes {
  element: HTMLDivElement;
  value: HTMLSpanElement;
  capacity: HTMLSpanElement;
  delta: HTMLSpanElement;
  gauge: HTMLDivElement;
  fill: HTMLDivElement;
}

/** Les nœuds d'une ressource, dans l'ordre de lecture du bandeau. */
function buildNodes(kind: ResourceKind, label: string): Nodes {
  const element = document.createElement("div");
  element.className = "nova-res";
  element.dataset.stock = kind;

  const icon = resourceIcon(kind);
  icon.classList.add("nova-icon--lg");

  const text = document.createElement("div");
  text.className = "nova-res-text";
  const name = document.createElement("span");
  name.className = "nova-res-label";
  name.textContent = label;
  const line = document.createElement("div");
  line.className = "nova-res-line";
  const value = document.createElement("span");
  value.className = "nova-res-value";
  const capacity = document.createElement("span");
  capacity.className = "nova-res-capacity";
  line.append(value, capacity);
  text.append(name, line);

  const delta = document.createElement("span");
  delta.className = "nova-res-delta";

  const gauge = document.createElement("div");
  gauge.className = "nova-res-gauge";
  gauge.setAttribute("role", "progressbar");
  gauge.setAttribute("aria-valuemin", "0");
  gauge.setAttribute("aria-valuemax", "100");
  const fill = document.createElement("div");
  fill.className = "nova-res-fill";
  gauge.appendChild(fill);

  element.append(icon, text, delta, gauge);
  return { element, value, capacity, delta, gauge, fill };
}

/** Deux vues identiques ne touchent pas au DOM. */
function sameView(a: ResourceView | null, b: ResourceView): boolean {
  return (
    a !== null &&
    a.value === b.value &&
    a.capacity === b.capacity &&
    a.percent === b.percent &&
    a.level === b.level &&
    a.title === b.title &&
    a.delta === b.delta &&
    a.deltaLevel === b.deltaLevel
  );
}

function levelOf(level: ResourceView["level"]): string {
  if (level === "nova-value--danger") return "danger";
  if (level === "nova-value--warn") return "warn";
  return "ok";
}

export function createResourceItem(kind: ResourceKind, label: string): ResourceItem {
  const nodes = buildNodes(kind, label);
  let last: ResourceView | null = null;

  function set(view: ResourceView): void {
    if (sameView(last, view)) return;
    last = view;
    nodes.value.textContent = view.value;
    nodes.value.className = ["nova-res-value", view.level].join(" ").trim();
    nodes.element.title = view.title;
    nodes.capacity.textContent = view.capacity ?? "";
    nodes.capacity.hidden = view.capacity === null;
    nodes.delta.textContent = view.delta ?? "";
    nodes.delta.className = ["nova-res-delta", view.deltaLevel].join(" ").trim();
    nodes.delta.hidden = view.delta === null;
    nodes.gauge.hidden = view.percent === null;
    if (view.percent === null) return;
    nodes.fill.style.width = `${String(view.percent)}%`;
    nodes.fill.dataset.level = levelOf(view.level);
    nodes.gauge.setAttribute("aria-valuenow", String(Math.round(view.percent)));
  }

  return { element: nodes.element, set };
}
