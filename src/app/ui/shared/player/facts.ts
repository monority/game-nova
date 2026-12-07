import { sectionHeader } from "../../kit.js";
import { factRow, materialCell } from "../facts.js";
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
type Cell = ReturnType<typeof materialCell>;

interface Header {
  clock: HTMLDivElement;
  alertsSection: HTMLDivElement;
  startHint: HTMLDivElement;
}

export interface People {
  population: Fact;
  workers: Fact;
}

export interface Survival {
  food: Fact;
  lean: Fact;
  water: Fact;
  air: Fact;
}

export interface Materials {
  wood: Cell;
  stone: Cell;
  planks: Cell;
  tools: Cell;
}

export interface Money {
  money: Fact;
}

/** Season, alerts, first-run hint — everything above the first section. */
export function buildHeader(element: HTMLElement): Header {
  const clock = document.createElement("div");
  clock.className = "nova-player-clock";
  clock.title = PLAYER_TITLE.clock;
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

  return { clock, alertsSection, startHint };
}

export function buildPeople(element: HTMLElement): People {
  element.appendChild(sectionHeader(PLAYER_SECTION.people));
  const population = factRow(PLAYER_LABEL.population);
  population.element.title = PLAYER_TITLE.population;
  const workers = factRow(PLAYER_LABEL.workers);
  element.append(population.element, population.detailElement);
  element.append(workers.element, workers.detailElement);
  return { population, workers };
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

export function buildMaterials(element: HTMLElement): Materials {
  element.appendChild(sectionHeader(PLAYER_SECTION.materials, true));
  const materials = document.createElement("div");
  materials.className = "nova-player-grid";
  const wood = materialCell(PLAYER_LABEL.wood, PLAYER_TITLE.wood);
  const stone = materialCell(PLAYER_LABEL.stone, PLAYER_TITLE.stone);
  const planks = materialCell(PLAYER_LABEL.planks, PLAYER_TITLE.planks);
  const tools = materialCell(PLAYER_LABEL.tools, PLAYER_TITLE.tools);
  materials.append(wood.element, stone.element, planks.element, tools.element);
  element.appendChild(materials);
  return { wood, stone, planks, tools };
}

export function buildMoney(element: HTMLElement, onShowCockpit: () => void): Money {
  element.appendChild(sectionHeader(PLAYER_SECTION.money, true));
  const money = factRow(PLAYER_LABEL.money);
  money.element.title = PLAYER_TITLE.money;
  element.append(money.element, money.detailElement);

  const cockpitButton = document.createElement("button");
  cockpitButton.type = "button";
  cockpitButton.className = "nova-btn nova-player-toggle";
  cockpitButton.dataset.action = "view-full";
  cockpitButton.textContent = PLAYER_LABEL.cockpitButton;
  cockpitButton.title = PLAYER_TITLE.cockpitButton;
  cockpitButton.addEventListener("click", () => onShowCockpit());
  element.appendChild(cockpitButton);
  return { money };
}
