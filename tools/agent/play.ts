import { createInitialState } from "@/domain/simulation/state.js";
import { applyCommand, type Command } from "@/domain/simulation/commands.js";
import { stepTicks } from "@/domain/simulation/tick.js";
import { BUILDING_DEFINITIONS, type BuildingType } from "@/content/buildings.js";
import { cellKey } from "@/domain/shared/cells.js";
import { parseSaveString, saveToString } from "@/application/persistence/save.js";
import type { WorldConfig } from "@/domain/world/world.js";
import { SHIPPED_WORLD_CONFIG } from "@/content/world.js";
import { asNumber, sampleOf, type Reply, type Runner, type Session } from "./play.session.js";
import { isFree, neighbors } from "./play.board.js";
import { formatMap, formatReport } from "./play.report.js";
import { plan } from "./play.plan.js";
import { assess, formatAssessment } from "./play.assess.js";

/**
 * Headless agent play surface (Step058 tooling).
 *
 * Purpose: let an agent actually PLAY the shipped game and judge its state,
 * instead of writing throwaway specs. Every mutation goes through the real
 * command layer and the real tick pipeline — no rule is reimplemented here.
 * The reading side composes the app's own queries (stats, forecasts, alerts,
 * staffing, milestones) so the verdict cannot drift from the UI.
 *
 * Protocol: one JSON object per line on stdin (or --script file).
 *   {"cmd":"init","seed":"agent-1","width":24,"height":24}
 *   {"cmd":"tick","n":200}
 *   {"cmd":"build","type":"farm","x":3,"y":5,"road":true}
 *   {"cmd":"plan","buildings":[{"type":"residence","x":10,"y":3}]}
 *   {"cmd":"do","command":{"kind":"placeRoads","cells":["3,4"]}}
 *   {"cmd":"report"} | {"cmd":"assess"} | {"cmd":"map"}
 *   {"cmd":"state"} | {"cmd":"save","path":"x.json"} | {"cmd":"load","path":"x.json"}
 *   {"cmd":"help"} | {"cmd":"quit"}
 *
 * Step153 pas 7 split this surface by seam, not by line count: this file is the
 * protocol (parse one line, route one command, emit one reply) and the write
 * path; `play.plan.ts` is the dry-run, `play.assess.ts` the verdict,
 * `play.report.ts` the reading, `play.board.ts` the cell questions and
 * `play.session.ts` the vocabulary they all share.
 */

/**
 * The agent plays the shipped game: the board is imported, never re-declared
 * (2026-11-27 audit, finding A4 — the bench's own copy had drifted to a single
 * 50-unit stone pile while the game shipped three 240-unit piles). `init` still
 * accepts explicit deposits for a scenario that wants another board on purpose.
 */
const DEFAULT_CONFIG: WorldConfig = SHIPPED_WORLD_CONFIG;

const HELP = [
  "NOVA agent play — JSONL on stdin, one object per line.",
  "  {\"cmd\":\"init\",\"seed\":\"agent-1\",\"width\":24,\"height\":24,\"woodDeposits\":[{\"x\":4,\"y\":4,\"amount\":60}]}",
  "  {\"cmd\":\"init\",\"wear\":true}  (D7 knob: the bill already ships on and only bites from Age 3)",
  "  {\"cmd\":\"tick\",\"n\":200}",
  "  {\"cmd\":\"build\",\"type\":\"farm\",\"x\":3,\"y\":5,\"road\":true}",
  "  {\"cmd\":\"plan\",\"buildings\":[{\"type\":\"residence\",\"x\":10,\"y\":3},{\"type\":\"farm\",\"x\":12,\"y\":3}]}",
  "  {\"cmd\":\"do\",\"command\":{\"kind\":\"setBuildingActive\",\"id\":\"building-3\",\"active\":false}}",
  "  {\"cmd\":\"report\"} | {\"cmd\":\"assess\"} | {\"cmd\":\"map\"} | {\"cmd\":\"state\"}",
  "  {\"cmd\":\"save\",\"path\":\"save.json\"} | {\"cmd\":\"load\",\"path\":\"save.json\"}",
  "  {\"cmd\":\"help\"} | {\"cmd\":\"quit\"}",
  "Flags: --json (one JSON reply per line) --quiet (report only on demand) --window N (stagnation window)",
].join("\n");

export async function run(io: Runner): Promise<number> {
  const json = io.argv.includes("--json");
  const quiet = io.argv.includes("--quiet");
  const windowFlag = io.argv.indexOf("--window");
  const windowValue = windowFlag >= 0 ? Number(io.argv[windowFlag + 1]) : 60;
  const session: Session = {
    state: createInitialState(DEFAULT_CONFIG),
    history: [],
    json,
    quiet,
    window: Number.isFinite(windowValue) && windowValue > 0 ? windowValue : 60,
  };
  session.history.push(sampleOf(session.state));

  const lines = io.input.split(/\r?\n/);
  if (io.input.trim().length === 0) {
    emit(session, { ok: true, text: HELP });
    return 0;
  }

  let failures = 0;
  for (let index = 0; index < lines.length; index++) {
    const raw = lines[index] ?? "";
    if (raw.trim().length === 0 || raw.trim().startsWith("#")) continue;
    let message: unknown;
    try {
      message = JSON.parse(raw);
    } catch (error) {
      failures += 1;
      emit(session, { ok: false, error: `invalid JSON on line ${index + 1}: ${String(error)}` });
      if (json) console.log(JSON.stringify({ line: index + 1, ok: false, error: "invalid JSON" }));
      continue;
    }
    if (typeof message !== "object" || message === null) {
      failures += 1;
      emit(session, { ok: false, error: `line ${index + 1}: expected an object` });
      continue;
    }
    const reply = await handle(session, message as Record<string, unknown>, io);
    if (!reply.ok) failures += 1;
    emit(session, reply);
    if ((message as Record<string, unknown>).cmd === "quit") break;
  }
  return failures > 0 ? 1 : 0;
}

function emit(session: Session, reply: Reply): void {
  if (session.json) {
    console.log(JSON.stringify(reply));
    return;
  }
  if (reply.text !== undefined) {
    console.log(reply.text);
    return;
  }
  if (reply.data !== undefined) {
    console.log(JSON.stringify(reply.data, null, 2));
    return;
  }
  if (!reply.ok) console.log("error: " + (reply.error ?? "unknown"));
}

/** One command, one reply: the routing table and the write path. */
async function handle(
  session: Session,
  message: Record<string, unknown>,
  io: Runner,
): Promise<Reply> {
  const kind = message.cmd;
  switch (kind) {
    case "init": {
      session.state = createInitialState(worldConfigFrom(message));
      // D7 measurement knob (docs/rebalance/v0.1/decisions/D7-tools-wear.md §7):
      // the flag ships on but the bill only bites from WEAR_START_AGE (Age 3),
      // so an agent measuring it on an early board forces it here — on the real
      // state and the real tick pipeline, no copy of the law.
      if (message.wear === true) session.state.wearEnabled = true;
      session.history = [sampleOf(session.state)];
      return { ok: true, text: formatReport(session) };
    }
    case "tick": {
      const n = Math.max(1, Math.min(5000, Math.floor(asNumber(message.n, 1))));
      stepTicks(session.state, n);
      session.history.push(sampleOf(session.state));
      return { ok: true, text: session.quiet ? `t=${session.state.tick}` : formatReport(session) };
    }
    case "do": {
      const command = message.command;
      if (typeof command !== "object" || command === null) {
        return { ok: false, error: "do needs a `command` object" };
      }
      const result = applyCommand(session.state, command as Command);
      return result.ok
        ? { ok: true, text: `ok · t=${session.state.tick}`, data: result }
        : { ok: false, error: result.reason, data: result };
    }
    case "build":
      return build(session, message);
    case "plan":
      return plan(session, message);
    case "wear": {
      // D7 measurement knob (same reason as init): flip the bill on a state
      // that was played without it, to ask "is it payable NOW?".
      session.state.wearEnabled = message.enabled !== false;
      return { ok: true, text: `wear=${session.state.wearEnabled} · t=${session.state.tick}` };
    }
    case "report":
      return { ok: true, text: formatReport(session) };
    case "assess":
      return { ok: true, text: formatAssessment(session), data: assess(session) };
    case "map":
      return { ok: true, text: formatMap(session.state) };
    case "state":
      return { ok: true, data: session.state };
    case "save": {
      const path = message.path;
      if (typeof path !== "string" || path.length === 0) return { ok: false, error: "save needs a path" };
      try {
        io.writeFile(path, saveToString(session.state));
      } catch (error) {
        return { ok: false, error: `save failed: ${String(error)}` };
      }
      return { ok: true, text: `saved t=${session.state.tick} → ${path}` };
    }
    case "load": {
      const path = message.path;
      if (typeof path !== "string" || path.length === 0) return { ok: false, error: "load needs a path" };
      try {
        session.state = parseSaveString(io.readFile(path));
      } catch (error) {
        return { ok: false, error: `load rejected: ${String(error)}` };
      }
      session.history = [sampleOf(session.state)];
      return { ok: true, text: formatReport(session) };
    }
    case "help":
      return { ok: true, text: HELP };
    case "quit":
      return { ok: true, text: `bye · t=${session.state.tick}` };
    default:
      return { ok: false, error: `unknown cmd: ${String(kind)} (try {"cmd":"help"})` };
  }
}

function build(session: Session, message: Record<string, unknown>): Reply {
  const typeName = message.type;
  if (typeof typeName !== "string" || !(typeName in BUILDING_DEFINITIONS)) {
    return { ok: false, error: `unknown building type: ${String(typeName)}` };
  }
  const type = typeName as BuildingType;
  const x = Math.floor(asNumber(message.x, -1));
  const y = Math.floor(asNumber(message.y, -1));
  const wantRoad = message.road !== false;
  const state = session.state;
  const notes: string[] = [];

  if (wantRoad) {
    const spot = neighbors(x, y).find((c) => isFree(state, c.x, c.y));
    if (!spot) return { ok: false, error: "no free neighbour for a road cell" };
    const road = applyCommand(state, { kind: "placeRoads", cells: [cellKey(spot.x, spot.y)] });
    if (!road.ok) return { ok: false, error: `road: ${road.reason}` };
    notes.push(`road ${spot.x},${spot.y}`);
  }
  const placed = applyCommand(state, { kind: "placeBuilding", type, x, y });
  if (!placed.ok) {
    return { ok: false, error: `building: ${placed.reason}`, text: `road-only (${notes.join(", ")}) · ${placed.reason}` };
  }
  const def = BUILDING_DEFINITIONS[type];
  notes.push(`${def.displayName} at ${x},${y} (−${def.moneyCost}$)`);
  return { ok: true, text: `ok · ${notes.join(" · ")}`, data: { type, x, y } };
}

function worldConfigFrom(message: Record<string, unknown>): WorldConfig {
  const seed = typeof message.seed === "string" ? message.seed : DEFAULT_CONFIG.seed;
  const width = Math.floor(asNumber(message.width, DEFAULT_CONFIG.width));
  const height = Math.floor(asNumber(message.height, DEFAULT_CONFIG.height));
  return {
    seed,
    width,
    height,
    woodDeposits: depositList(message.woodDeposits) ?? [...(DEFAULT_CONFIG.woodDeposits ?? [])],
    stoneDeposits: depositList(message.stoneDeposits) ?? [...(DEFAULT_CONFIG.stoneDeposits ?? [])],
  };
}

function depositList(value: unknown): Array<{ x: number; y: number; amount: number }> | null {
  if (!Array.isArray(value)) return null;
  const out: Array<{ x: number; y: number; amount: number }> = [];
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) continue;
    const e = entry as Record<string, unknown>;
    out.push({
      x: Math.floor(asNumber(e.x, 0)),
      y: Math.floor(asNumber(e.y, 0)),
      amount: Math.floor(asNumber(e.amount, 0)),
    });
  }
  return out;
}
