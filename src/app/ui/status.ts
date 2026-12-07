/**
 * The status line and its screen-reader twin (Step163, out of `ui.ts`): the
 * visible sentence, plus a polite live region that mirrors it when the change
 * is an outcome. Hover validation passes `announce: false` so the region is
 * not spammed by pointer movement.
 */

interface StatusLine {
  setStatus(message: string, announce?: boolean): void;
}

/** Visually hidden polite live region — the announcement channel. */
function liveRegion(root: HTMLElement, dataKey: string): HTMLDivElement {
  const region = document.createElement("div");
  region.className = "nova-sr-only";
  region.dataset.announcer = dataKey;
  region.setAttribute("role", "status");
  region.setAttribute("aria-live", "polite");
  root.appendChild(region);
  return region;
}

export function createStatusLine(root: HTMLElement): StatusLine {
  const status = document.createElement("div");
  status.className = "nova-status";
  root.appendChild(status);
  const announcer = liveRegion(root, "status");

  return {
    setStatus(message: string, announce = true): void {
      status.textContent = message;
      if (announce) announcer.textContent = message;
    },
  };
}
