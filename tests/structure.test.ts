import { describe, expect, it } from "vitest";
import * as ts from "typescript";

/**
 * Structural guards (Step146 §9, executed as R0).
 *
 * These assertions judge PLACEMENT, never behaviour: which layer may import
 * which, how big a file of the UI layer may grow, how many player sentences and
 * unused exports are allowed to sit outside their home. They are a ratchet —
 * the numbers below are what the repository measured on 2026-12-04, and they
 * may only go down. When a change legitimately lowers one, lower the constant
 * in the same commit; never raise one without recording why in
 * `docs/roadmap/Step146-code-audit-refactor.md`.
 *
 * Files are read through `import.meta.glob`, so the test needs no filesystem
 * types (this repository carries none) and the same sources the bundler sees.
 *
 * Limits, stated plainly: the scans read text, so a dynamic import or a
 * re-export chain can slip past them. Alias imports are resolved to the target
 * they name (Step147 C2), and the sentence count runs on source with comments
 * removed, so an apostrophe in prose cannot invent a literal (Step147 C3). What
 * it still counts is a literal, not a sentence: a 30+ character console message
 * counts as copy. Their job is to raise the cost of a regression, not to make
 * one impossible.
 */

const SOURCE = import.meta.glob("/src/**/*.ts", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

/**
 * L'IA de banc (Step174) : les joueurs qui prennent les décisions — le
 * gouverneur, sa croissance, ses bandes, la pierre, les objectifs. Les sondes
 * (`selfplay.woodchain.ts`) en sont exclues : ce sont des transcriptions de
 * mesure, pas des décisions, et une sonde peut légitimement être longue.
 *
 * Alias globs resolve to the same sources the bundler sees, exactly like
 * `SOURCE`; the rule is the same 60 lines, because a 400-line `playGame` is
 * how the AI became impossible to reason about (Step174 measured it at 421).
 */
const AI_SOURCE = import.meta.glob(
  "/tests/selfplay.{governor,growth,mothballs,stoneage,objectives}.ts",
  { query: "?raw", import: "default", eager: true },
) as Record<string, string>;

/**
 * Everything that may legitimately consume a `src/` export. `tools/` belongs
 * here: the agent bench and the mutation prober import the domain by name (and
 * quote constants in their reports), so a search that stopped at `tests/` would
 * call a live export dead and invite its deletion.
 */
const CORPUS = import.meta.glob("/{src,tests,e2e,tools}/**/*.{ts,mjs}", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

/** Glob keys are root-absolute; the docs write paths without the leading slash. */
function id(path: string): string {
  return path.replace(/^\//, "");
}

function filesUnder(directory: string): string[] {
  const prefix = `/${directory}/`;
  return Object.keys(SOURCE)
    .filter((path) => path.startsWith(prefix))
    .sort();
}

function source(path: string): string {
  return SOURCE[path] ?? "";
}

/** Every module specifier of a file, both `from "x"` and bare `import "x"`. */
function specifiers(text: string): string[] {
  const found: string[] = [];
  for (const match of text.matchAll(/(?:from|import)\s*["']([^"']+)["']/g)) {
    const spec = match[1];
    if (spec !== undefined) found.push(spec);
  }
  return found;
}

/** Resolve `.`/`..` segments without `node:path`; returns a root-absolute path. */
function resolveFrom(file: string, spec: string): string {
  const current = file.split("/").filter(Boolean);
  current.pop(); // the file itself
  for (const part of spec.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") current.pop();
    else current.push(part);
  }
  return `/${current.join("/")}`.replace(/\.js$/, ".ts");
}

/** Repo-relative target of a specifier, or null when it is a package. */
function targetOf(file: string, spec: string): string | null {
  if (spec.startsWith(".")) return id(resolveFrom(file, spec));
  if (spec.startsWith("@/")) return `src/${spec.slice(2).replace(/\.js$/, ".ts")}`;
  return null;
}

/**
 * Name of a function-like node, as the pin table writes it: the declared name,
 * else the variable it is assigned to, else the property key, else
 * `<anonymous>`. A computed key has no stable name and says so.
 */
function functionName(node: ts.Node): string {
  const named = (node as { name?: ts.Node }).name;
  if (named !== undefined && ts.isIdentifier(named)) return named.text;
  const parent = node.parent;
  if (parent !== undefined && ts.isVariableDeclaration(parent) && ts.isIdentifier(parent.name)) {
    return parent.name.text;
  }
  if (parent !== undefined && ts.isPropertyAssignment(parent)) {
    const key = parent.name;
    if (ts.isIdentifier(key) || ts.isStringLiteral(key)) return key.text;
  }
  return "<anonymous>";
}

function isDirectChild(file: string, directory: string): boolean {
  const prefix = `/${directory}/`;
  return file.startsWith(prefix) && !file.slice(prefix.length).includes("/");
}

/**
 * Strip comments but keep string contents (Step147 C3). A regex cannot do
 * this: `//` inside a literal is not a comment and an apostrophe inside a
 * comment is not a quote — the naive counter read both wrong and invented
 * literals several hundred characters long.
 */
function withoutComments(text: string): string {
  let out = "";
  let i = 0;
  let quote: string | null = null;
  while (i < text.length) {
    const char = text[i] ?? "";
    const next = text[i + 1];
    if (quote !== null) {
      out += char;
      if (char === "\\") {
        out += next ?? "";
        i += 2;
        continue;
      }
      if (char === quote) quote = null;
      i += 1;
      continue;
    }
    if (char === "/" && next === "/") {
      while (i < text.length && text[i] !== "\n") i += 1;
      continue;
    }
    if (char === "/" && next === "*") {
      i += 2;
      while (i < text.length && !(text[i] === "*" && text[i + 1] === "/")) i += 1;
      i += 2;
      continue;
    }
    if (char === '"' || char === "'" || char === "`") quote = char;
    out += char;
    i += 1;
  }
  return out;
}

/** `a b c` with class-name tokens: a CSS list, not a sentence. */
const CLASS_LIST = /^[a-z][a-z0-9-]*(?: [a-z][a-z0-9-]*)+$/;

describe("structure", () => {
  it("keeps the dependency direction: domain and application never reach up", () => {
    const violations: string[] = [];
    for (const file of [...filesUnder("src/domain"), ...filesUnder("src/application")]) {
      for (const spec of specifiers(source(file))) {
        const target = targetOf(file, spec);
        if (target !== null && (target.startsWith("src/app/") || target.startsWith("src/renderer/"))) {
          violations.push(`${id(file)} imports ${spec}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it("keeps the renderer below application: it may not import the app or a query", () => {
    const violations: string[] = [];
    for (const file of filesUnder("src/renderer")) {
      for (const spec of specifiers(source(file))) {
        const target = targetOf(file, spec);
        if (target !== null && (target.startsWith("src/app/") || target.startsWith("src/application/"))) {
          violations.push(`${id(file)} imports ${spec}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it("keeps panels independent: a panel knows the kit, shared/ and copy/, never another panel", () => {
    const allowed = ["./kit.js", "./viewMode.js"];
    const allowedTargets = ["src/app/ui/kit.ts", "src/app/ui/viewMode.ts"];
    // Known violations, pinned as an EXACT set so one cannot hide behind
    // another. Step153 P1 resolved the first (the palette moved to
    // `ui/shared/palette.ts`, the home the rule always named for shared
    // widgets, so `controlsPanel` stopped reaching `../details.js`); P6
    // resolved the last (the workforce sentences moved to
    // `ui/copy/workforce.ts`, so `playerPanel` no longer imports `statsPanel`).
    // The list stays here, empty: the next violation fails loudly.
    const known = [] as string[];
    const violations: string[] = [];
    for (const file of filesUnder("src/app/ui").filter((path) => isDirectChild(path, "src/app/ui"))) {
      // `ui.ts` is the facade: assembling the panels is its whole job.
      if (id(file) === "src/app/ui/ui.ts") continue;
      for (const spec of specifiers(source(file))) {
        if (spec.startsWith(".")) {
          if (allowed.includes(spec)) continue;
          if (spec.startsWith("./shared/") || spec.startsWith("./copy/")) continue;
          violations.push(`${id(file)} imports ${spec}`);
          continue;
        }
        // Alias imports were the hole Step147 F4 proved: `@/app/ui/statsPanel.js`
        // from a panel reached another panel and the rule never looked, while
        // the alias is the repository's dominant style. Resolve the specifier and
        // judge the panel it actually names; package and application imports stay
        // outside this rule (a panel may read a query type).
        const target = targetOf(file, spec);
        if (target === null) continue;
        if (!target.startsWith("src/app/ui/")) continue;
        if (target.startsWith("src/app/ui/shared/") || target.startsWith("src/app/ui/copy/")) continue;
        if (allowedTargets.includes(target) || target === id(file)) continue;
        violations.push(`${id(file)} imports ${spec}`);
      }
    }
    expect(violations.sort()).toEqual(known);
  });

  it("keeps the app layer's files small: 300 lines, or the file's recorded ceiling", () => {
    const BASE = 300;
    // Measured 2026-12-04; Step146 §6 lowers each one as R1/R3 splits it.
    // Step153 split boot (99), controlsPanel (220), playerPanel (257) and
    // statsPanel (429 → 427 → 131) under the 300 base, so the table is empty:
    // every file of `src/app` is now held by the base alone.
    const ceilings: Record<string, number> = {};
    const oversized: string[] = [];
    for (const file of filesUnder("src/app")) {
      const lines = source(file).replace(/\n$/, "").split("\n").length;
      const ceiling = Math.max(BASE, ceilings[id(file)] ?? 0);
      if (lines > ceiling) oversized.push(`${id(file)}: ${lines} lines, ceiling ${ceiling}`);
    }
    expect(oversized).toEqual([]);
  });

  it("keeps the application layer's files small: 300 lines", () => {
    // Step168: `stats.ts` and `save-sections.ts` were 486 lines each — one
    // file, four jobs. They are split (stats/types + stats/readers, and the
    // three section readers) and the ceiling now covers the layer, not just a
    // recorded exception.
    const oversized: string[] = [];
    for (const file of filesUnder("src/application")) {
      const lines = source(file).replace(/\n$/, "").split("\n").length;
      if (lines > 300) oversized.push(`${id(file)}: ${lines} lines`);
    }
    expect(oversized).toEqual([]);
  });

  it("keeps player copy in one house: no new sentence outside ui/copy/", () => {
    // Ratchet across `src/app` (Step147 C3: see below), re-measured
    // 2026-12-05: 126 → 120 after Step153 P1/P5 (the inspection sentences left
    // `input.ts`), then 120 → 117 after P6 (the workforce copy and the cockpit
    // rows left `statsPanel.ts`, and three literals moved into `ui/copy/`).
    // 2026-12-07: 117 → 85 once the whole player screen — labels, titles and
    // every conditional sentence — moved to `ui/copy/player.ts`, then 85 → 54
    // when the cockpit rows, the inspection hover and the per-type building
    // prose followed into `ui/copy/`, then 54 → 44 with the controls bar, then
    // 44 → 36 with the inspection panel and the status/announcement copy, and
    // 36 → 0 when the handlers, the input layer, the forecast, the progression
    // panel and the session messages followed. The ratchet is now a plain rule:
    // a player sentence outside `ui/copy/` fails the suite.
    const COPY_BASELINE = 0;
    const literal = /"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g;
    const counts: Record<string, number> = {};
    let total = 0;
    for (const file of filesUnder("src/app")) {
      if (id(file).startsWith("src/app/ui/copy/") || id(file) === "src/app/diagnostics.ts") continue;
      let count = 0;
      for (const match of withoutComments(source(file)).matchAll(literal)) {
        const content = match[1] ?? match[2] ?? match[3] ?? "";
        if (content.length < 30 || !content.includes(" ")) continue;
        if (!/[A-Za-z\u00C0-\u017F]/.test(content)) continue; // no letter, no sentence
        if (CLASS_LIST.test(content)) continue; // a CSS class list is not copy
        count += 1;
      }
      if (count > 0) counts[id(file)] = count;
      total += count;
    }
    expect(total, `player sentences outside ui/copy/: ${JSON.stringify(counts)}`).toBeLessThanOrEqual(
      COPY_BASELINE,
    );
  });

  it("keeps every source file small: 300 lines, or the file's recorded ceiling", () => {
    // Step170 : le domaine n'était tenu par aucune borne (seuls `app` et
    // `application` l'étaient). Le plafond vaut maintenant pour TOUT `src/`.
    // Les trois derniers dépassements ont été découpés le 2026-12-10 :
    // `content/buildings.ts` 348 → 290 (la route dans `content/roads.ts`,
    // l'échelle des maisons dans `content/residence.ts`), `resource/forest.ts`
    // 320 → 252 (l'arithmétique de gisement dans `forest.ground.ts`, la marche
    // du compte à rebours dans `forest.countdown.ts`) et `simulation/state.ts`
    // 304 → 224 (les trois ouvertures dans `simulation/bootstrap.ts`). Le
    // tableau est vide : une nouvelle exception serait un échec, pas une
    // tolérance.
    const BASE = 300;
    const ceilings: Record<string, number> = {};
    const oversized: string[] = [];
    for (const file of filesUnder("src")) {
      const lines = source(file).replace(/\n$/, "").split("\n").length;
      const ceiling = Math.max(BASE, ceilings[id(file)] ?? 0);
      if (lines > ceiling) oversized.push(`${id(file)}: ${lines} lines, ceiling ${ceiling}`);
    }
    expect(oversized).toEqual([]);
  });

  it("keeps functions small: 60 lines, or the function's recorded ceiling", () => {
    // Step171 : la mesure lit l'AST TypeScript, pas le texte. La version
    // précédente ne voyait que les `function` de premier niveau, jusqu'à la
    // première ligne `}` : une flèche de 200 lignes, une méthode de classe et
    // un accesseur lui échappaient entièrement. Ici, TOUTE fonction est
    // mesurée — déclaration, expression, flèche, méthode, getter, setter,
    // constructeur — par sa longueur physique en lignes (première à dernière).
    //
    // Mesuré le 2026-12-10 sur l'AST : 915 fonctions dans `src/`, 23 au-dessus
    // de 60 lignes. Le lot du même jour les a toutes découpées, et la table des
    // exceptions est VIDE. Elle reste dans le test comme le seul chemin
    // documenté pour une régression acceptée un jour — et une entrée devenue
    // inutile (fonction ≤ 60 lignes ou disparue) fait échouer le test, pour
    // que la table ne puisse pas vieillir en mémoire.
    const BASE = 60;
    const ceilings: Record<string, number> = {};

    /** Physical line span of every function in `src/`, keyed `path:name`. */
    const measured = new Map<string, number>();
    for (const file of filesUnder("src")) {
      const parsed = ts.createSourceFile(id(file), source(file), ts.ScriptTarget.Latest, true);
      const visit = (node: ts.Node): void => {
        if (
          ts.isFunctionDeclaration(node) ||
          ts.isFunctionExpression(node) ||
          ts.isArrowFunction(node) ||
          ts.isMethodDeclaration(node) ||
          ts.isGetAccessor(node) ||
          ts.isSetAccessor(node) ||
          ts.isConstructorDeclaration(node)
        ) {
          const lines =
            parsed.getLineAndCharacterOfPosition(node.getEnd()).line -
            parsed.getLineAndCharacterOfPosition(node.getStart(parsed)).line +
            1;
          const key = `${id(file)}:${functionName(node)}`;
          // Two same-named functions in one file (two `read` methods, two
          // anonymous callbacks) are judged by the longest of them: the rule is
          // about a ceiling, not about a headcount.
          measured.set(key, Math.max(measured.get(key) ?? 0, lines));
        }
        ts.forEachChild(node, visit);
      };
      visit(parsed);
    }

    const offenders: string[] = [];
    for (const [name, lines] of measured) {
      const ceiling = Math.max(BASE, ceilings[name] ?? 0);
      if (lines > ceiling) offenders.push(`${name}: ${lines} lines, ceiling ${ceiling}`);
    }
    // A pin whose function shrank or left the tree is stale: removing it is the
    // only way to keep the table a measurement instead of a memory.
    const stale = Object.keys(ceilings).filter(
      (name) => (measured.get(name) ?? 0) <= BASE || !measured.has(name),
    );
    expect(offenders, "functions over their ceiling").toEqual([]);
    expect(stale, "stale pins: remove these entries").toEqual([]);
  });

  it("keeps the AI's decisions small: 60 lines, no exception", () => {
    // Step174. The governor's `playGame` had grown to 421 lines — a single loop
    // holding the readings, the tool guard, the growth groups, the research,
    // the warehouses, the door and the stop conditions. The split (same
    // behaviour, proven by the 16 self-play guards reading the same marks and
    // printing the same numbers) named the steps: `readTurn` reads, `runMothballs`
    // guards, `buildActions` decides (core, then the five growth groups),
    // `advanceDoor` opens, `recordTrajectory` traces, `closeRun` stops, and
    // `playGame` composes them in eight lines.
    //
    // The table is EMPTY, exactly like the `src/` ratchet above: no exception
    // for the measurement instrument. The mechanism stays, because a future
    // exception must be written here, measured, and forced down — and a stale
    // entry (the function shrank under 60 or disappeared) fails this test.
    const BASE = 60;
    const ceilings: Record<string, number> = {};

    const measured = new Map<string, number>();
    for (const [path, text] of Object.entries(AI_SOURCE)) {
      const parsed = ts.createSourceFile(id(path), text, ts.ScriptTarget.Latest, true);
      const visit = (node: ts.Node): void => {
        if (
          ts.isFunctionDeclaration(node) ||
          ts.isFunctionExpression(node) ||
          ts.isArrowFunction(node) ||
          ts.isMethodDeclaration(node) ||
          ts.isGetAccessorDeclaration(node) ||
          ts.isSetAccessorDeclaration(node) ||
          ts.isConstructorDeclaration(node)
        ) {
          const lines =
            parsed.getLineAndCharacterOfPosition(node.getEnd()).line -
            parsed.getLineAndCharacterOfPosition(node.getStart(parsed)).line +
            1;
          const key = `${id(path)}:${functionName(node)}`;
          measured.set(key, Math.max(measured.get(key) ?? 0, lines));
        }
        ts.forEachChild(node, visit);
      };
      visit(parsed);
    }

    const offenders: string[] = [];
    for (const [name, lines] of measured) {
      const ceiling = Math.max(BASE, ceilings[name] ?? 0);
      if (lines > ceiling) offenders.push(`${name}: ${lines} lines, ceiling ${ceiling}`);
    }
    const stale = Object.keys(ceilings).filter(
      (name) => (measured.get(name) ?? 0) <= BASE || !measured.has(name),
    );
    expect(offenders, "AI functions over their ceiling").toEqual([]);
    expect(stale, "stale AI pins: remove these entries").toEqual([]);
  });

  it("keeps unused exports from accumulating: a ratchet over the source tree", () => {
    // Ratchet, measured 2026-12-04: 60 exported symbols had no consumer.
    // 2026-12-05, R2 in three passes: the nineteen FUNCTIONS only their own
    // module called went first (`foodSpoils`, `seasonAt`, `normalizeWorldConfig`,
    // `wearsTools`, …): 60 → 41. Then the corpus learned `tools/`, which the
    // bench and the mutation prober read: four "orphans" were alive there
    // (`ROAD_MONEY_COST_PER_CELL`, `AdmissionGate`, `STARVATION_LOSS_PER_TICK`,
    // `StoredSpeedId`), 41 → 36 after the recount. Then the twenty-four types and
    // twelve constants left, each still used inside its own module, so dropping
    // `export` removed surface and nothing else: 36 → 0. The constant only goes
    // down: a new orphan is a regression now, not a tolerance.
    const EXPORT_BASELINE = 0;
    const exported =
      /^export\s+(?:declare\s+)?(?:async\s+)?(?:const|let|function|class|interface|type|enum)\s+([A-Za-z0-9_$]+)/gm;
    const reexported = /^export\s*\{([^}]*)\}/gm;

    const consumers = Object.entries(CORPUS).map(([file, text]) => ({ file, text }));
    const orphans: string[] = [];

    for (const file of filesUnder("src")) {
      const names = new Set<string>();
      for (const match of source(file).matchAll(exported)) if (match[1] !== undefined) names.add(match[1]);
      for (const match of source(file).matchAll(reexported)) {
        for (const part of (match[1] ?? "").split(",")) {
          const name = part.trim().split(/\s+as\s+/).pop()?.trim();
          if (name !== undefined && name !== "") names.add(name);
        }
      }
      const others = consumers
        .filter((entry) => entry.file !== file)
        .map((entry) => entry.text)
        .join("\n");
      for (const name of names) {
        const reference = new RegExp(`\\b${name.replace(/\$/g, "\\$")}\\b`);
        if (!reference.test(others)) orphans.push(`${id(file)}: ${name}`);
      }
    }

    expect(
      orphans.length,
      `exports with no consumer (R2 removes them): ${orphans.join(", ")}`,
    ).toBeLessThanOrEqual(EXPORT_BASELINE);
  });
});
