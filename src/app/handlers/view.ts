import { applyCommand } from "@/domain/simulation/commands.js";
import { getResourceContributors, type SurvivalResource } from "@/application/queries/analysis.js";
import {
  coerceOverlayMode,
  coerceSpeedId,
  savePreferences,
} from "@/application/persistence/preferences.js";
import { nextEventFrequency } from "@/domain/events/events.js";
import type { OverlayMode } from "@/renderer/overlay.js";
import { refreshStats } from "../session.js";
import { eventsDisabledLine, eventsEnabledLine, overlayLine } from "../ui/copy/commands.js";
import { withUi, type HandlerContext } from "./context.js";

export function changeOverlay(ctx: HandlerContext, mode: OverlayMode): void {
  withUi(ctx, (ui) => {
    const { session } = ctx;
    session.overlayMode = mode;
    session.renderer.setOverlay(mode);
    ui.setStatus(mode === "none" ? "" : overlayLine(mode));
    savePreferences(localStorage, {
      speedId: coerceSpeedId(session.lastSpeedId),
      overlay: coerceOverlayMode(mode),
    });
  });
}

export function clickForecastRow(ctx: HandlerContext, resource: SurvivalResource): void {
  ctx.session.ui?.showDrillDown(getResourceContributors(ctx.session.state, resource));
}

export function toggleEvents(ctx: HandlerContext): void {
  withUi(ctx, (ui) => {
    const { session } = ctx;
    const enabled = !session.state.eventsEnabled;
    const result = applyCommand(session.state, {
      kind: "configureEvents",
      enabled,
      frequency: session.state.eventFrequency,
    });
    if (result.ok) {
      ui.setStatus(enabled ? eventsEnabledLine() : eventsDisabledLine());
    }
    refreshStats(session);
  });
}

export function cycleEventsFrequency(ctx: HandlerContext): void {
  withUi(ctx, () => {
    const { session } = ctx;
    applyCommand(session.state, {
      kind: "configureEvents",
      enabled: session.state.eventsEnabled,
      frequency: nextEventFrequency(session.state.eventFrequency),
    });
    refreshStats(session);
  });
}
