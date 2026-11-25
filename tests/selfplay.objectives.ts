import type { GameState } from "@/domain/simulation/state.js";
import { housingCapacity } from "@/domain/population/population.js";
import { FOOD_PER_COLONIST_PER_TICK } from "@/domain/production/production.js";
import { FOOD_RESERVE_TICKS } from "@/domain/storage/reserve.js";

/**
 * What the scripted player is trying to do (Step107).
 *
 * Until now the governor's goals were implicit: an ordered list of builds in
 * `playGame`, with comments explaining each rule. That is a policy, not a
 * statement of purpose — nothing said what a GOOD game looks like, so nothing
 * could compare two postures, and a posture that quietly switched the whole
 * industry off for 1 500 ticks looked exactly like one that ran it.
 *
 * This module writes the goals down as data: one line per objective, each with
 * a target and a weight, each read from the game's own facts (never from a
 * copy of a price). `scoreGame` turns a state into a mark between 0 and 1 plus
 * a per-objective breakdown, so a trial run can say "this player scored 0.61,
 * and 0.06 of what it missed was feeding people" instead of "it reached tick
 * 1 500".
 *
 * This is the harness's judgement of a game, NOT a game rule: nothing here is
 * read by the tick, and changing a weight changes no colony. The weights say
 * what the owner's game is for — people first, then the age they live in, then
 * the things that make an age reachable. Money is deliberately absent: it is a
 * means (the governor banks for techs), not a goal in itself.
 *
 * Targets are the game's own doors where a door exists (the Age-3 gate wants
 * 20 slots, the reserve doctrine wants 5 ticks of food), so the score grades
 * the player by the same law the game grades them with.
 */

export interface Objective {
  id: string;
  /** What a player would say the goal is, in one line. */
  label: string;
  /** Weight in the final mark; the weights of all objectives sum to 1. */
  weight: number;
  /** The target the objective is marked against. */
  goal: number;
  /** The state's current value, in the objective's own unit. */
  read: (state: GameState) => number;
}

/** Colonists housed and fed: the number every age gate is really about. */
export const POPULATION_GOAL = 24;
/** Slots, not houses: the Age-3 gate asks 20, and a small margin keeps the
 *  ladder in play rather than the footprint. */
export const SLOTS_GOAL = 24;
/** Techs the Age-2 gate asks; past it the catalog is a money sink, not a goal. */
export const TECHS_GOAL = 5;
/** Tools that make a level-3 house reachable once, plus wear. */
export const TOOLS_GOAL = 8;
/** Workplaces that turn wood into planks and planks into tools: one lumber
 *  camp, one quarry, four workshops on the reference line. */
export const INDUSTRY_GOAL = 6;

function ticksOf(state: GameState, stock: number): number {
  return state.population === 0 ? 0 : stock / (state.population * FOOD_PER_COLONIST_PER_TICK);
}

export const OBJECTIVES: Objective[] = [
  {
    id: "feed",
    label: "Tenir la réserve de nourriture",
    weight: 0.18,
    goal: FOOD_RESERVE_TICKS,
    read: (state) => ticksOf(state, state.resources.food),
  },
  {
    id: "drink",
    label: "Tenir deux ticks d'eau",
    weight: 0.1,
    goal: 2,
    read: (state) => ticksOf(state, state.resources.water),
  },
  {
    id: "people",
    label: "Faire grandir la colonie",
    weight: 0.2,
    goal: POPULATION_GOAL,
    read: (state) => state.population,
  },
  {
    id: "home",
    label: "Loger tout le monde",
    weight: 0.14,
    goal: SLOTS_GOAL,
    read: (state) => housingCapacity(state),
  },
  {
    id: "age",
    label: "Traverser les âges",
    weight: 0.16,
    goal: 2,
    // Age 1 is the start line, not progress: it reads 0 and Age 3 reads 1.
    read: (state) => state.age - 1,
  },
  {
    id: "techs",
    label: "Chercher les technologies",
    weight: 0.1,
    goal: TECHS_GOAL,
    read: (state) => state.researchedTechs.length,
  },
  {
    id: "tools",
    label: "Fabriquer des outils",
    weight: 0.06,
    goal: TOOLS_GOAL,
    read: (state) => state.resources.tools,
  },
  {
    id: "industry",
    label: "Faire tourner l'industrie",
    weight: 0.06,
    goal: INDUSTRY_GOAL,
    read: (state) =>
      Object.values(state.buildings).filter(
        (b) =>
          b.active &&
          (b.type === "lumberCamp" || b.type === "quarry" || b.type === "workshop"),
      ).length,
  },
];

export interface ObjectiveRow {
  id: string;
  label: string;
  value: number;
  goal: number;
  weight: number;
  /** Clamped share of the goal reached, 0..1. */
  progress: number;
  /** Weight × progress: what this line contributes to the mark. */
  points: number;
  /** Weight − points: what this line cost the mark. */
  lost: number;
}

export interface GameScore {
  /** 0..1, the weighted sum of the objectives. */
  total: number;
  rows: ObjectiveRow[];
  tick: number;
  age: number;
  population: number;
}

/**
 * Step109: goal overrides, one entry per objective, keyed by objective id.
 *
 * The targets above are a judgement of what a good game is, and Step108 showed
 * they are now saturable (a perfect mark on two maps). Before any of them is
 * moved, the bench needs to know what moving one would do — so a caller can be
 * marked against a stricter set without a single default changing. An empty
 * record is the shipped judgement, to the digit.
 */
export type GoalOverrides = Readonly<Record<string, number>>;

/**
 * Mark one state. Progress is clamped per objective, so passing a target pays
 * nothing extra: a granary of 400 is not twice as good a game as one of 200,
 * it is a colony that stopped needing farms. Objectives the state cannot move
 * yet (tools before the industry runs) simply sit at 0 and are visible in the
 * breakdown, which is what the learner reads to decide what to try next.
 *
 * `goals` (Step109) re-marks the same state against other targets; see
 * `GoalOverrides`. Absent ids keep the declared target.
 */
export function scoreGame(state: GameState, goals: GoalOverrides = {}): GameScore {
  const rows: ObjectiveRow[] = OBJECTIVES.map((objective) => {
    const value = objective.read(state);
    const goal = goals[objective.id] ?? objective.goal;
    const progress = goal <= 0 ? 0 : Math.max(0, Math.min(1, value / goal));
    return {
      id: objective.id,
      label: objective.label,
      value,
      goal,
      weight: objective.weight,
      progress,
      points: progress * objective.weight,
      lost: (1 - progress) * objective.weight,
    };
  });
  return {
    total: rows.reduce((sum, row) => sum + row.points, 0),
    rows,
    tick: state.tick,
    age: state.age,
    population: state.population,
  };
}

/** One line per objective, for a bench log. */
export function formatScore(score: GameScore): string {
  const parts = score.rows.map(
    (row) => `${row.id} ${row.value.toFixed(row.goal >= 4 ? 0 : 1)}/${row.goal}`,
  );
  return `score ${score.total.toFixed(3)} · pop ${score.population} · age ${score.age} · ${parts.join(" ")}`;
}

/**
 * The objectives that cost the mark the most, biggest first — "what did this
 * game miss", not "what did it get". The learner prints these so a low mark is
 * never just a number.
 */
export function worstObjectives(score: GameScore, count = 3): ObjectiveRow[] {
  return [...score.rows]
    .filter((row) => row.lost > 0)
    .sort((a, b) => b.lost - a.lost || a.progress - b.progress)
    .slice(0, count);
}
