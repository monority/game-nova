/**
 * Which left panel the game opens: the player screen or the full cockpit.
 *
 * This is a view preference, never a game setting: it is not saved with the
 * colony, never read by the simulation, and a shared link always opens the
 * same surface for both players.
 */

export type ViewMode = "player" | "full";

/** Presentation preference only (`localStorage`), never part of a save. */
const VIEW_STORAGE_KEY = "nova-view-mode";

/**
 * The player screen is the game's interface; the cockpit is a diagnostic
 * surface. `?view=full` opens it directly. `?beta=1` / `?beta=0` stay
 * supported as aliases of the retired beta view, so old links keep working.
 */
export function initialViewMode(): ViewMode {
  let fromUrl: string | null = null;
  try {
    const params = new URLSearchParams(location.search);
    fromUrl = params.get("view");
    const beta = params.get("beta");
    if (beta === "1") return "player";
    if (beta === "0") return "full";
  } catch {
    // no location (headless import): the stored choice still applies
  }
  if (fromUrl === "player" || fromUrl === "full") return fromUrl;
  try {
    return localStorage.getItem(VIEW_STORAGE_KEY) === "full" ? "full" : "player";
  } catch {
    return "player";
  }
}

/** Remembered for the next visit; a disabled storage only loses the memory. */
export function persistViewMode(mode: ViewMode): void {
  try {
    localStorage.setItem(VIEW_STORAGE_KEY, mode);
  } catch {
    // storage disabled: the choice still holds for this session
  }
}
