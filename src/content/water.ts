import type { WaterPressureLevel } from "@/domain/water/water.js";

/**
 * The hydric gauge's bands, in the player's words. The domain answers a code
 * (`normal | tension | crisis | grave | critical`) and never a sentence; this
 * is the one table that turns it into words, read by the cockpit and by the
 * alert stream so the two surfaces cannot name the same band differently.
 *
 * It lives in `content/` next to the season labels for the same reason: the
 * labels are game data, not UI code, and `application/` may not import `app/`.
 */
const PRESSURE_LEVEL_LABEL: Record<WaterPressureLevel, string> = {
  normal: "normal",
  tension: "tension",
  crisis: "crise",
  grave: "grave",
  critical: "critique",
};

export function pressureLevelLabel(level: WaterPressureLevel): string {
  return PRESSURE_LEVEL_LABEL[level];
}
