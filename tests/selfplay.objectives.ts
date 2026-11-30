import type { GameState } from "@/domain/simulation/state.js";
import { housingCapacity } from "@/domain/population/population.js";
import { maxResidenceLevel, residenceLevelDefinition } from "@/content/buildings.js";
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
 * what the owner's game is for — a colony that houses people well, then the age
 * they live in, then the things that make an age reachable. Money is
 * deliberately absent: it is a means (the governor banks for techs), not a goal
 * in itself.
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

/**
 * Step110: beds in houses at the last rung of the residence ladder.
 *
 * Until this step the mark counted colonists (`POPULATION_GOAL = 24`), and
 * Step109 showed what that costs: at 24 the mark stops paying for people, so a
 * colony of 39 ranked ninth and the only number that changed the ranking was a
 * number nobody could derive from the game. Counting bodies also rewards the
 * cheapest way to a body — sprawl, one plank per bed — and is blind to whether
 * anybody lives *well*.
 *
 * The owner's genre settles it: in Kingdoms Reborn the goal is not a headcount,
 * it is a settlement whose houses have climbed their tiers with their needs
 * held. Nova already has that ladder (`RESIDENCE_LEVELS`, stone then tools) and
 * calls it the colony's spine, so the mark now counts the top rung instead of
 * the queue outside it. It also cannot saturate the way a headcount does: the
 * top rung needs a quarry and a workshop that actually run.
 *
 * 18 = six houses at three beds, below the Age-3 gate's 20 slots on purpose: a
 * goal a colony can pass while still small. Like every other target this is a
 * judgement to be measured, not a rule — move it and the bench re-marks.
 */
export const LADDER_GOAL = 18;
/** Slots, not houses: the Age-3 gate asks 20, and a small margin keeps the
 *  ladder in play rather than the footprint. */
export const SLOTS_GOAL = 24;
/** Techs the Age-2 gate asks; past it the catalog is a money sink, not a goal. */
export const TECHS_GOAL = 5;
/** Tools that make a level-3 house reachable once, plus wear. */
export const TOOLS_GOAL = 8;
/** Workplaces that turn wood into planks and planks into tools: one lumber
 *  camp, one quarry, four workshops on the reference line. Step116: counted on
 *  the postes that are STAFFED, not on the buildings that are merely active —
 *  see the `industry` row below. */
export const INDUSTRY_GOAL = 6;

/**
 * Beds in houses that reached the last rung. Needs are graded by `feed` and
 * `drink`, not multiplied into this line: folding two doors into one number
 * would hide which one failed, and the breakdown is the point of the mark.
 */
function bedsAtTopLevel(state: GameState): number {
  const top = maxResidenceLevel();
  return Object.values(state.buildings).reduce((sum, building) => {
    if (building.type !== "residence" || building.level < top) return sum;
    return sum + (residenceLevelDefinition(building.level)?.housing ?? 0);
  }, 0);
}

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
    id: "ladder",
    label: "Monter les maisons au dernier palier",
    weight: 0.2,
    goal: LADDER_GOAL,
    read: (state) => bedsAtTopLevel(state),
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
    // Step116: `b.active` alone measured 6/6 on a colony where three workshops
    // of four had no worker and planks were frozen — a line that pays the same
    // for an industry that is switched on and one that is running. The reading
    // is now the game's own notion of a workplace in use, the same one
    // `toolReserveTarget` (src/domain/building/tools.ts) charges the tool bill
    // on: active AND staffed. `active` stays in the conjunction because a
    // mothballed building can still carry a stale `staffed` flag for a tick;
    // `staffed` alone would read it as working.
    read: (state) =>
      Object.values(state.buildings).filter(
        (b) =>
          b.active &&
          b.staffed &&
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
