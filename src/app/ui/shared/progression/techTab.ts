import { resourceIcon } from "../icons.js";
import { sectionHeader, textButton } from "../../kit.js";
import {
  TECH_TAB,
  acquiredGroupLabel,
  pastGroupLabel,
  techEffectLine,
  techRequiresLine,
  techUnlockLine,
} from "../../copy/techs.js";
import type { TechView } from "./types.js";

/**
 * L'onglet Technologies (Step179) : les technos DE L'ÂGE COURANT d'abord, avec
 * leur effet en une ligne et leur prix ; les âges passés et les technos déjà
 * acquises sont repliés dessous.
 *
 * Pourquoi l'âge courant seul : à l'âge 3, la liste affichait les huit
 * technos non achetées depuis l'âge 1, dont deux à 10 bois à côté de deux à
 * 1 200 $. Ce ne sont pas les mêmes décisions et ce n'était pas la même
 * échelle ; la liste de l'âge redevient une liste courte (2 à 4 lignes).
 */

export interface TechTab {
  element: HTMLDivElement;
  /** Le stock a changé : repeint les prix sans reconstruire la liste. */
  setAffordable(techs: TechView[]): void;
}

interface TechRow {
  button: HTMLButtonElement;
}

/** Une recherche se lit comme un prix : nom à gauche, icône et nombre à droite. */
function createResearchRow(tech: TechView, onClick: () => void): { element: HTMLDivElement; row: TechRow } {
  const element = document.createElement("div");
  element.className = "nova-tech";

  const button = textButton("", `research-${tech.id}`, onClick);
  button.classList.add("nova-research");
  const name = document.createElement("span");
  name.className = "nova-research-name";
  name.textContent = tech.displayName;
  const cost = document.createElement("span");
  cost.className = "nova-costs";
  if (tech.woodCost > 0) {
    const amount = document.createElement("span");
    amount.textContent = String(tech.woodCost);
    cost.append(resourceIcon("wood"), amount);
  } else {
    cost.textContent = `${String(tech.cost)}$`;
  }
  button.replaceChildren(name, cost);
  button.title =
    tech.requires === null
      ? TECH_TAB.affordable
      : [TECH_TAB.affordable, techRequiresLine(tech.requires)].join(" · ");

  const effect = document.createElement("div");
  effect.className = "nova-tech-effect";
  // L'effet chiffré, puis ce que la techno ouvre : les deux promesses sur une
  // ligne, séparées par un point médian (le panneau n'a pas la hauteur d'un
  // paragraphe).
  effect.textContent = [techEffectLine(tech.effect), techUnlockLine(tech.unlocks)]
    .filter((part): part is string => part !== null)
    .join(" · ");

  element.append(button, effect);
  // La techno préalable manquante (2026-12-11), sous l'effet : c'est une
  // promesse qui n'est pas encore à portée, pas une ligne de prix.
  if (tech.requires !== null) {
    const requires = document.createElement("div");
    requires.className = "nova-tech-requires";
    requires.textContent = techRequiresLine(tech.requires);
    element.appendChild(requires);
  }
  return { element, row: { button } };
}

/** Un groupe replié : rien ne coûte de hauteur tant qu'on ne l'ouvre pas. */
function collapsible(summaryText: string): { element: HTMLDetailsElement; body: HTMLDivElement } {
  const details = document.createElement("details");
  details.className = "nova-details";
  const summary = document.createElement("summary");
  summary.textContent = summaryText;
  const body = document.createElement("div");
  body.className = "nova-details-body";
  details.append(summary, body);
  return { element: details, body };
}

function acquiredGroup(names: string[]): HTMLDetailsElement {
  const group = collapsible(acquiredGroupLabel(names.length));
  group.body.textContent = names.join(" · ");
  return group.element;
}

export function createTechTab(
  techsNow: TechView[],
  techsPast: TechView[],
  researched: string[],
  onResearchTech: (techId: string) => void,
): TechTab {
  const element = document.createElement("div");
  element.className = "nova-tabpanel-body";
  element.dataset.panel = "techs";

  element.appendChild(sectionHeader(TECH_TAB.title, true));

  const rows = new Map<string, TechRow>();
  if (techsNow.length === 0) {
    const empty = document.createElement("div");
    empty.className = "nova-sub";
    empty.textContent = TECH_TAB.empty;
    element.appendChild(empty);
  }
  for (const tech of techsNow) {
    const { element: rowElement, row } = createResearchRow(tech, () => onResearchTech(tech.id));
    rows.set(tech.id, row);
    element.appendChild(rowElement);
  }

  if (techsPast.length > 0) {
    const past = collapsible(pastGroupLabel(techsPast.length));
    for (const tech of techsPast) {
      const { element: rowElement, row } = createResearchRow(tech, () => onResearchTech(tech.id));
      rows.set(tech.id, row);
      past.body.appendChild(rowElement);
    }
    element.appendChild(past.element);
  }

  if (researched.length > 0) element.appendChild(acquiredGroup(researched));

  function setAffordable(techs: TechView[]): void {
    for (const tech of techs) {
      const row = rows.get(tech.id);
      if (!row) continue;
      row.button.dataset.affordable = tech.affordable ? "true" : "false";
    }
  }
  setAffordable([...techsNow, ...techsPast]);

  return { element, setAffordable };
}
