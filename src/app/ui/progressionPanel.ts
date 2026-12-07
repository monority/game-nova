import type { MilestoneStatus } from "@/domain/progression/progression.js";
import { TECH_DEFINITIONS } from "@/content/techs.js";
import { panel, sectionHeader, liveStatRow, textButton, type LiveStatRow } from "./kit.js";
import {
  PROGRESSION_SECTION,
  advanceAgeLabel,
  ageTitle,
  milestoneValue,
  researchedTechsLine,
  techButtonLabel,
} from "./copy/progression.js";

/**
 * Progression panel: age header, milestone rows, research list and the
 * advance action. Tier2: the DOM shell rebuilds only when the structure
 * changes (age, milestone set, available techs, advance availability);
 * milestone values and the researched line update in place every tick.
 *
 * Step163: the shell rebuild moved out of `createProgressionPanel`, and the
 * researched line reads `TECH_DEFINITIONS[id].displayName` — the local map it
 * used to read knew five of the nine technologies, so the three Age-2 ones
 * were printed as raw ids.
 */

export interface ProgressionInfo {
  age: number;
  ageName: string;
  milestones: MilestoneStatus[];
  canAdvance: boolean;
  /** This is the last age with content: no advance action exists (Step153). */
  finalAge: boolean;
  availableTechs: Array<{ id: string; displayName: string; cost: number; woodCost: number }>;
  researchedTechs: string[];
}

interface ProgressionPanel {
  element: HTMLDivElement;
  update(info: ProgressionInfo): void;
}

interface Shell {
  milestoneRows: Map<string, LiveStatRow>;
  researchedLine: HTMLDivElement;
}

function buildShell(
  element: HTMLElement,
  info: ProgressionInfo,
  callbacks: { onResearchTech(techId: string): void; onAdvanceAge(): void },
): Shell {
  element.replaceChildren();
  const milestoneRows = new Map<string, LiveStatRow>();

  const header = document.createElement("div");
  header.textContent = ageTitle(info.ageName, info.age);
  header.className = "nova-title";
  element.appendChild(header);

  element.appendChild(sectionHeader(PROGRESSION_SECTION.milestones));
  for (const milestone of info.milestones) {
    const row = liveStatRow(milestone.label);
    milestoneRows.set(milestone.id, row);
    element.appendChild(row.element);
  }

  element.appendChild(sectionHeader(PROGRESSION_SECTION.research, true));
  const researchedLine = document.createElement("div");
  researchedLine.className = "nova-sub";
  element.appendChild(researchedLine);
  for (const tech of info.availableTechs) {
    // Age 1 buys knowledge with timber, not money (2026-12-04) — showing
    // "0$" would read as a free technology instead of a wood-priced one.
    const price = tech.woodCost > 0 ? `${tech.woodCost} wood` : `${tech.cost}$`;
    const button = textButton(techButtonLabel(tech.displayName, price), `research-${tech.id}`, () => {
      callbacks.onResearchTech(tech.id);
    });
    element.appendChild(button);
  }

  if (info.canAdvance && !info.finalAge) {
    const advance = textButton(advanceAgeLabel(info.age + 1), "advance-age", () => {
      callbacks.onAdvanceAge();
    });
    advance.classList.add("nova-btn--accent");
    element.appendChild(advance);
  } else if (info.finalAge) {
    const last = document.createElement("div");
    last.className = "nova-sub";
    last.textContent = PROGRESSION_SECTION.finalAge;
    element.appendChild(last);
  }

  return { milestoneRows, researchedLine };
}

export function createProgressionPanel(callbacks: {
  onResearchTech(techId: string): void;
  onAdvanceAge(): void;
}): ProgressionPanel {
  const { element } = panel("progression");

  let lastStructure = "";
  let shell: Shell | null = null;

  function update(info: ProgressionInfo): void {
    // structure = what the DOM shape depends on; values below update in place
    const structure = JSON.stringify({
      age: info.age,
      ageName: info.ageName,
      milestoneIds: info.milestones.map((m) => m.id),
      techIds: info.availableTechs.map((t) => t.id),
      canAdvance: info.canAdvance,
      finalAge: info.finalAge,
    });
    if (structure !== lastStructure || shell === null) {
      lastStructure = structure;
      shell = buildShell(element, info, callbacks);
    }
    for (const milestone of info.milestones) {
      const row = shell.milestoneRows.get(milestone.id);
      if (!row) continue;
      row.set(
        milestone.done
          ? "✓"
          : milestoneValue(Math.min(milestone.value, milestone.threshold), milestone.threshold),
        milestone.done ? "nova-value--ok" : undefined,
      );
    }
    const text = researchedTechsLine(
      info.researchedTechs.map((id) => TECH_DEFINITIONS[id]?.displayName ?? id),
    );
    if (shell.researchedLine.textContent !== text) shell.researchedLine.textContent = text;
  }

  return { element, update };
}
