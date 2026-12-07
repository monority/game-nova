import { sectionHeader } from "../../kit.js";
import { factRow, materialCell } from "../facts.js";

/**
 * The player screen's five blocks, built once (Step162 split out of
 * `playerPanel.ts`). Each builder appends its rows in the order the player
 * reads them and returns the handles the renderer writes through, so a new
 * fact is one line here and one line in `render.ts`.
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

  return { clock, alertsSection, startHint };
}

export function buildPeople(element: HTMLElement): People {
  element.appendChild(sectionHeader("People"));
  const population = factRow("Population");
  population.element.title =
    "Colonists / beds. A new colonist arrives only while a bed, food and water are available.";
  const workers = factRow("Workers");
  element.append(population.element, population.detailElement);
  element.append(workers.element, workers.detailElement);
  return { population, workers };
}

export function buildSurvival(element: HTMLElement): Survival {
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
  return { food, lean, water, air };
}

export function buildMaterials(element: HTMLElement): Materials {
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
  return { wood, stone, planks, tools };
}

export function buildMoney(element: HTMLElement, onShowCockpit: () => void): Money {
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
  cockpitButton.addEventListener("click", () => onShowCockpit());
  element.appendChild(cockpitButton);
  return { money };
}
