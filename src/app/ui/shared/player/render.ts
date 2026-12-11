import type { FactRow } from "../facts.js";
import type { People, Survival } from "./facts.js";
import type { FactView, PeopleView, SurvivalView } from "./view.js";

/**
 * The player screen's writers (Step163): one per block, each assigning a
 * block of the view-model to its DOM handles. No threshold, no sentence and no
 * severity lives here any more — those are in `view.ts`, where a Node test can
 * read them.
 */

function applyFact(part: FactRow, view: FactView): void {
  // Step179 L6 : une ligne masquée n'écrit rien, détail compris — un panneau
  // qui se remplit de zéros est un panneau qu'on ne lit plus.
  const hidden = view.hidden === true;
  if (part.element.hidden !== hidden) part.element.hidden = hidden;
  if (hidden) {
    part.detailElement.hidden = true;
    return;
  }
  part.set(view.value, view.valueModifier, view.detail, view.detailModifier, view.title);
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
