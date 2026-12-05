import type { GameState } from "@/domain/simulation/state.js";

/**
 * Shared vocabulary of the agent bench (Step153 pas 7).
 *
 * These four shapes and two helpers are the only things every command of the
 * surface needs to agree on: what the runner gives the tool, what one sample of
 * the colony looks like, what a session carries between lines, and what a reply
 * is. Everything else lives with the decision it serves — the split follows
 * seams, not line counts.
 */
export interface Runner {
  argv: string[];
  input: string;
  readFile(path: string): string;
  writeFile(path: string, text: string): void;
}

/** One row of the history the verdict reads for stagnation. */
export interface Sample {
  tick: number;
  pop: number;
  money: number;
  food: number;
  water: number;
}

export interface Session {
  state: GameState;
  history: Sample[];
  json: boolean;
  quiet: boolean;
  window: number;
}

export interface Reply {
  ok: boolean;
  text?: string;
  data?: unknown;
  error?: string;
}

export function sampleOf(state: GameState): Sample {
  return {
    tick: state.tick,
    pop: state.population,
    money: Math.floor(state.resources.money),
    food: Math.floor(state.resources.food),
    water: Math.floor(state.resources.water),
  };
}

/** A finite number, or the fallback: JSON messages are untrusted input. */
export function asNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}
