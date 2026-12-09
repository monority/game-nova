import type { FactRow } from "../facts.js";
import type { Money, Materials, People, Survival } from "./facts.js";
import type { FactView, MaterialsView, PeopleView, SurvivalView } from "./view.js";

/**
 * The player screen's writers (Step163): one per block, each assigning a
 * block of the view-model to its DOM handles. No threshold, no sentence and no
 * severity lives here any more — those are in `view.ts`, where a Node test can
 * read them.
 */

function applyFact(part: FactRow, view: FactView): void {
  part.set(view.value, view.valueModifier, view.detail, view.detailModifier, view.title);
}

export function renderClock(clock: string, target: HTMLDivElement): void {
  target.textContent = clock;
}

export function renderPeople(view: PeopleView, parts: People): void {
  applyFact(parts.population, view.population);
  applyFact(parts.satisfaction, view.satisfaction);
  parts.satisfactionFill.style.width = `${view.satisfactionBar}%`;
  parts.satisfactionFill.dataset.band = view.satisfactionBand;
  applyFact(parts.workers, view.workers);
}

export function renderSurvival(view: SurvivalView, parts: Survival): void {
  applyFact(parts.food, view.food);
  applyFact(parts.lean, view.lean);
  applyFact(parts.water, view.water);
  applyFact(parts.air, view.air);
}

export function renderMaterials(view: MaterialsView, parts: Materials): void {
  parts.wood.set(view.wood);
  parts.stone.set(view.stone);
  parts.planks.set(view.planks);
  parts.tools.set(view.tools);
}

export function renderMoney(view: FactView, parts: Money): void {
  applyFact(parts.money, view);
}
