import type { MilestoneStatus } from "@/domain/progression/progression.js";
import { liveStatRow, sectionHeader, textButton, type LiveStatRow } from "../../kit.js";
import {
  PROGRESSION_SECTION,
  advanceAgeLabel,
  ageTitle,
  milestoneValue,
} from "../../copy/progression.js";

/**
 * L'onglet Âge (Step179, extrait de `progressionPanel.ts`) : le titre, les
 * jalons et la porte. Rien de plus — la recherche est partie dans son propre
 * onglet, parce qu'une seule boîte ne peut pas dire à la fois « où j'en suis »
 * et « qu'est-ce que j'achète » sans faire défiler la porte hors de vue.
 */

interface MilestoneRow {
  row: LiveStatRow;
  bar: HTMLDivElement;
  fill: HTMLDivElement;
}

export interface AgeTab {
  element: HTMLDivElement;
  milestoneRows: Map<string, MilestoneRow>;
}

/**
 * Un jalon se lit comme une jauge : le libellé, la valeur, et trois pixels qui
 * montrent le chemin parcouru. La barre est construite une fois avec la ligne
 * et ne bouge qu'en largeur (Step178, lot 3).
 */
function milestoneRow(label: string): MilestoneRow {
  const row = liveStatRow(label);
  const bar = document.createElement("div");
  bar.className = "nova-milestone";
  const fill = document.createElement("div");
  fill.className = "nova-milestone-fill";
  bar.appendChild(fill);
  return { row, bar, fill };
}

interface AgeTabInfo {
  age: number;
  ageName: string;
  milestones: MilestoneStatus[];
  canAdvance: boolean;
  finalAge: boolean;
}

/** La porte : le bouton qui change d'âge, ou le mot de la fin. */
function createDoor(info: AgeTabInfo, onAdvanceAge: () => void): HTMLDivElement {
  const door = document.createElement("div");
  door.className = "nova-door";
  if (info.canAdvance && !info.finalAge) {
    const advance = textButton(advanceAgeLabel(info.age + 1), "advance-age", onAdvanceAge);
    advance.classList.add("nova-btn--accent");
    door.appendChild(advance);
  } else if (info.finalAge) {
    const last = document.createElement("div");
    last.className = "nova-sub";
    last.textContent = PROGRESSION_SECTION.finalAge;
    door.appendChild(last);
  }
  return door;
}

export function createAgeTab(info: AgeTabInfo, onAdvanceAge: () => void): AgeTab {
  const element = document.createElement("div");
  element.className = "nova-tabpanel-body";
  element.dataset.panel = "age";

  const title = document.createElement("div");
  title.textContent = ageTitle(info.ageName, info.age);
  title.className = "nova-title";
  element.appendChild(title);

  element.appendChild(sectionHeader(PROGRESSION_SECTION.milestones));
  const milestoneRows = new Map<string, MilestoneRow>();
  for (const milestone of info.milestones) {
    const row = milestoneRow(milestone.label);
    milestoneRows.set(milestone.id, row);
    element.appendChild(row.row.element);
    element.appendChild(row.bar);
  }

  element.appendChild(createDoor(info, onAdvanceAge));
  return { element, milestoneRows };
}

/** Peint les valeurs des jalons sur place (aucune reconstruction du DOM). */
export function paintMilestones(rows: Map<string, MilestoneRow>, milestones: MilestoneStatus[]): void {
  for (const milestone of milestones) {
    const row = rows.get(milestone.id);
    if (!row) continue;
    row.row.set(
      milestone.done
        ? "✓"
        : milestoneValue(Math.min(milestone.value, milestone.threshold), milestone.threshold),
      milestone.done ? "nova-value--ok" : undefined,
    );
    // Une barre pleine pour un jalon tenu, sinon la part acquise ; rien sous
    // 1 % pour que la ligne reste lisible quand rien n'avance.
    const ratio = milestone.threshold > 0 ? milestone.value / milestone.threshold : 1;
    const percent = milestone.done ? 100 : Math.max(0, Math.min(99, Math.round(ratio * 100)));
    row.fill.style.width = `${String(percent)}%`;
    row.fill.dataset.level = milestone.done ? "ok" : percent < 34 ? "warn" : "";
  }
}
