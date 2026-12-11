import type { OverlayMode } from "@/renderer/overlay.js";
import { row, setActive, textButton } from "../../kit.js";
import { CONTROLS_COPY, OVERLAY_LABEL, OVERLAY_LEGENDS } from "../../copy/controls.js";

/**
 * Les calques (Step179 L6) : neuf boutons ne sont pas une rangée, c'est un
 * menu. La rangée vit derrière UN bouton « Calques » qui la déplie au clic ;
 * fermé, le bouton porte le nom du calque actif (et un point), pour qu'un
 * joueur qui a teinté la carte ne l'oublie pas en repliant.
 *
 * L'état est celui de l'interface, pas de la sauvegarde : un rechargement
 * rouvre le jeu sur la carte nue, comme avant.
 */

/** One toggle per overlay, in reading order; the legend is the hover. */
const OVERLAY_MODES: OverlayMode[] = [
  "none",
  "staffing",
  "causes",
  "deposits",
  "food",
  "water",
  "pollution",
  "population",
  "logistics",
];

export function createOverlayRow(onOverlayChanged: (mode: OverlayMode) => void): HTMLDivElement {
  const element = document.createElement("div");
  element.className = "nova-layerbox";

  const list = row("nova-row--gap nova-overlay-list");
  list.hidden = true;

  let active: OverlayMode = "none";

  const toggle = textButton(CONTROLS_COPY.overlayMenu, "overlay-menu", () => {
    list.hidden = !list.hidden;
    toggle.setAttribute("aria-expanded", list.hidden ? "false" : "true");
    toggle.dataset.active = list.hidden ? "false" : "true";
  });
  toggle.classList.add("nova-overlay-menu");
  toggle.setAttribute("aria-expanded", "false");
  toggle.title = CONTROLS_COPY.overlayMenuTitle;

  function paintToggle(): void {
    const name = active === "none" ? null : OVERLAY_LABEL[active];
    // Assemblé en liste : un gabarit de 30 caractères hors `ui/copy/` casse le
    // ratchet de copie.
    toggle.textContent = [CONTROLS_COPY.overlayMenu, name].filter((part) => part !== null).join(" · ");
    toggle.dataset.filtered = name === null ? "false" : "true";
  }

  for (const mode of OVERLAY_MODES) {
    const button = textButton(OVERLAY_LABEL[mode], `overlay-${mode}`, () => {
      onOverlayChanged(mode);
      setActive(list, button);
      active = mode;
      paintToggle();
    });
    button.classList.add("nova-overlay-btn");
    button.title = OVERLAY_LEGENDS[mode];
    list.appendChild(button);
  }

  element.append(toggle, list);
  return element;
}
