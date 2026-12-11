import type { MilestoneStatus } from "@/domain/progression/progression.js";
import { TECH_DEFINITIONS } from "@/content/techs.js";
import { panel } from "./kit.js";
import { TECH_TAB } from "./copy/techs.js";
import { createAgeTab, paintMilestones, type AgeTab } from "./shared/progression/ageTab.js";
import { createTechTab, type TechTab } from "./shared/progression/techTab.js";
import type { TechView } from "./shared/progression/types.js";

/**
 * Progression panel: two tabs in ONE box (Step179).
 *
 * The box used to do three jobs — where I stand (milestones), what I buy
 * (research), what I do next (the age door) — and at Age 3 the eight research
 * buttons pushed the door out of the panel. The column is 240 px wide, so a
 * fourth box was not an option: the age keeps its tab, the technologies get
 * their own. Tier2 is preserved: the shell rebuilds only when the structure
 * changes (age, milestone set, tech sets, door); milestone values and each
 * price's affordability update in place every tick.
 */

export type { TechView } from "./shared/progression/types.js";

export interface ProgressionInfo {
  age: number;
  ageName: string;
  milestones: MilestoneStatus[];
  canAdvance: boolean;
  /** This is the last age with content: no advance action exists (Step153). */
  finalAge: boolean;
  /** Shipped technologies of the current age, not researched yet. */
  techsNow: TechView[];
  /** Shipped technologies of earlier ages, not researched yet. */
  techsPast: TechView[];
  researchedTechs: string[];
}

interface ProgressionPanel {
  element: HTMLDivElement;
  update(info: ProgressionInfo): void;
}

type TabId = "age" | "techs";

interface Shell {
  ageTab: AgeTab;
  techTab: TechTab;
}

interface Tabs {
  element: HTMLDivElement;
  badge: HTMLSpanElement;
  paintActive(tab: TabId): void;
}

/** Un onglet : un vrai bouton, annoncé comme tel (role=tab, aria-selected). */
function createTab(id: TabId, label: string, onClick: () => void): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "nova-tab";
  button.dataset.tab = id;
  button.setAttribute("role", "tab");
  button.textContent = label;
  button.addEventListener("click", onClick);
  return button;
}

/** La barre d'onglets garde sa hauteur quand le panneau défile (sticky CSS). */
function createTabs(onSelect: (tab: TabId) => void): Tabs {
  const element = document.createElement("div");
  element.className = "nova-tabs";
  element.setAttribute("role", "tablist");
  const ageButton = createTab("age", TECH_TAB.age, () => onSelect("age"));
  const techButton = createTab("techs", TECH_TAB.label, () => onSelect("techs"));
  const badge = document.createElement("span");
  badge.className = "nova-tab-badge";
  techButton.appendChild(badge);
  element.append(ageButton, techButton);
  return {
    element,
    badge,
    paintActive(tab) {
      for (const [id, button] of [
        ["age", ageButton],
        ["techs", techButton],
      ] as const) {
        const selected = id === tab;
        if (selected) button.dataset.active = "true";
        else delete button.dataset.active;
        button.setAttribute("aria-selected", String(selected));
      }
    },
  };
}

/** Ce que le DOM dépend de : jamais le stock (l'abordabilité se peint sur place). */
function structureKey(info: ProgressionInfo): string {
  return JSON.stringify({
    age: info.age,
    ageName: info.ageName,
    milestoneIds: info.milestones.map((milestone) => milestone.id),
    techsNow: info.techsNow.map((tech) => tech.id),
    techsPast: info.techsPast.map((tech) => tech.id),
    researched: info.researchedTechs,
    canAdvance: info.canAdvance,
    finalAge: info.finalAge,
  });
}

export function createProgressionPanel(callbacks: {
  onResearchTech(techId: string): void;
  onAdvanceAge(): void;
}): ProgressionPanel {
  const { element } = panel("progression");
  const tabs = createTabs((tab) => showTab(tab));

  let activeTab: TabId = "age";
  let shell: Shell | null = null;
  let lastStructure = "";

  function showTab(tab: TabId): void {
    activeTab = tab;
    tabs.paintActive(tab);
    if (shell === null) return;
    shell.ageTab.element.hidden = tab !== "age";
    shell.techTab.element.hidden = tab !== "techs";
  }

  function paintBadge(info: ProgressionInfo): void {
    const count = info.techsNow.filter((tech) => tech.affordable).length;
    tabs.badge.textContent = String(count);
    tabs.badge.hidden = count === 0;
  }

  function build(info: ProgressionInfo): Shell {
    element.replaceChildren(tabs.element);
    // Le panneau défile quand l'âge ajoute des jalons ; sans ça, le clic sur
    // « Passer à l'âge » (en bas) laissait le panneau défilé (2026-12-10).
    element.scrollTop = 0;
    const names = info.researchedTechs.map((id) => TECH_DEFINITIONS[id]?.displayName ?? id);
    const next: Shell = {
      ageTab: createAgeTab(info, callbacks.onAdvanceAge),
      techTab: createTechTab(info.techsNow, info.techsPast, names, callbacks.onResearchTech),
    };
    element.append(next.ageTab.element, next.techTab.element);
    // `showTab` returns early while `shell` is still null (it is assigned by
    // this very call), so the initial visibility is applied here.
    tabs.paintActive(activeTab);
    next.ageTab.element.hidden = activeTab !== "age";
    next.techTab.element.hidden = activeTab !== "techs";
    return next;
  }

  function update(info: ProgressionInfo): void {
    const structure = structureKey(info);
    if (structure !== lastStructure || shell === null) {
      lastStructure = structure;
      shell = build(info);
    }
    paintMilestones(shell.ageTab.milestoneRows, info.milestones);
    shell.techTab.setAffordable([...info.techsNow, ...info.techsPast]);
    paintBadge(info);
  }

  return { element, update };
}
