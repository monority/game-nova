import { applyCommand } from "@/domain/simulation/commands.js";
import { AGE_NAMES } from "@/content/progression.js";
import { refusalLine } from "../refusals.js";
import { cannotAdvanceLine, cannotResearchLine, researchedLine, welcomeLine } from "../ui/copy/commands.js";
import { refreshStats } from "../session.js";
import { withUi, type HandlerContext } from "./context.js";

export function researchTech(ctx: HandlerContext, techId: string): void {
  withUi(ctx, (ui) => {
    const { session } = ctx;
    const result = applyCommand(session.state, { kind: "researchTech", techId });
    ui.setStatus(result.ok ? researchedLine(techId) : cannotResearchLine(refusalLine(result.reason)));
    refreshStats(session);
    session.renderer.update(session.state);
  });
}

export function advanceAge(ctx: HandlerContext): void {
  withUi(ctx, (ui) => {
    const { session } = ctx;
    const result = applyCommand(session.state, { kind: "advanceAge" });
    ui.setStatus(
      result.ok
        ? welcomeLine(AGE_NAMES[session.state.age] ?? `Age ${session.state.age}`)
        : cannotAdvanceLine(refusalLine(result.reason)),
    );
    session.renderer.update(session.state);
    refreshStats(session);
  });
}
