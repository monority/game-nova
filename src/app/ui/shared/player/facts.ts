import { sectionHeader } from "../../kit.js";
import { factRow } from "../facts.js";
import { MIN_QUALITY_FOR_ADMISSION } from "@/domain/environment/environment.js";
import {
  PLAYER_LABEL,
  PLAYER_SECTION,
  PLAYER_TITLE,
  airTitle,
} from "../../copy/player.js";

/**
 * The player screen's five blocks, built once (Step162 split out of
 * `playerPanel.ts`). Each builder appends its rows in the order the player
 * reads them and returns the handles the renderer writes through, so a new
 * fact is one line here and one line in `render.ts`. The words are imported
 * from `../copy/player.ts` (Step163): this file owns placement, not prose.
 */

type Fact = ReturnType<typeof factRow>;

export interface People {
  population: Fact;
  satisfaction: Fact;
  /** The bar under the percentage; the fill is the only moving part. */
  satisfactionFill: HTMLDivElement;
  workers: Fact;
}

export interface Survival {
  food: Fact;
  lean: Fact;
  water: Fact;
  air: Fact;
}

export function buildPeople(element: HTMLElement): People {
  element.appendChild(sectionHeader(PLAYER_SECTION.people));
  const population = factRow(PLAYER_LABEL.population);
  population.element.title = PLAYER_TITLE.population;
  const satisfaction = factRow(PLAYER_LABEL.satisfaction);
  satisfaction.element.title = PLAYER_TITLE.satisfaction;
  const workers = factRow(PLAYER_LABEL.workers);
  // The bar is one element and one fill, appended once: the renderer only moves
  // the width, so a tick cannot rebuild the panel (Step167 P3).
  const satisfactionBar = document.createElement("div");
  satisfactionBar.className = "nova-satisfaction";
  const satisfactionFill = document.createElement("div");
  satisfactionFill.className = "nova-satisfaction-fill";
  satisfactionBar.appendChild(satisfactionFill);
  element.append(population.element, population.detailElement);
  element.append(satisfaction.element, satisfactionBar, satisfaction.detailElement);
  element.append(workers.element, workers.detailElement);
  return { population, satisfaction, satisfactionFill, workers };
}

export function buildSurvival(element: HTMLElement): Survival {
  element.appendChild(sectionHeader(PLAYER_SECTION.survival, true));
  const food = factRow(PLAYER_LABEL.food);
  food.element.title = PLAYER_TITLE.food;
  const lean = factRow(PLAYER_LABEL.lean);
  lean.element.title = PLAYER_TITLE.lean;
  const water = factRow(PLAYER_LABEL.water);
  water.element.title = PLAYER_TITLE.water;
  const air = factRow(PLAYER_LABEL.air);
  air.element.title = airTitle(MIN_QUALITY_FOR_ADMISSION);
  element.append(food.element, food.detailElement);
  element.append(lean.element, lean.detailElement);
  element.append(water.element, water.detailElement);
  element.append(air.element, air.detailElement);
  return { food, lean, water, air };
}

/**
 * Le seul bouton du panneau : le cockpit complet, en bas, en retrait. Les
 * stocks (bois, pierre, planches, outils, nourriture, eau, argent) sont partis
 * dans le bandeau du haut (Step178) : le panneau garde les questions auxquelles
 * un nombre ne répond pas seul — qui est là, qui travaille, qui a soif.
 */
export function buildCockpitLink(element: HTMLElement, onShowCockpit: () => void): void {
  const cockpitButton = document.createElement("button");
  cockpitButton.type = "button";
  cockpitButton.className = "nova-btn nova-player-toggle";
  cockpitButton.dataset.action = "view-full";
  cockpitButton.textContent = PLAYER_LABEL.cockpitButton;
  cockpitButton.title = PLAYER_TITLE.cockpitButton;
  cockpitButton.addEventListener("click", () => onShowCockpit());
  element.appendChild(cockpitButton);
}
