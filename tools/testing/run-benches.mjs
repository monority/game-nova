#!/usr/bin/env node
/**
 * Les cinq bancs de mesure, lancés ensemble (Step168).
 *
 * Ils sont opt-in (`skipIf(!ENABLED)`) pour ne pas peser sur `pnpm check`, et
 * c'est exactement pour cela qu'ils pourrissent : le 2026-12-09, `measure-scale`
 * mourait en `insufficientWood` et `measure-money` affirmait encore un revenu de
 * 2 quand le jeu en mesurait 86. Ce script les exécute tous, avec leur variable,
 * et sort en erreur dès que l'un ne mesure plus rien.
 *
 *   pnpm run test:benches
 */
import { spawnSync } from "node:child_process";

const BENCHES = [
  { file: "tests/measure-scale.test.ts", env: "MEASURE_SCALE" },
  { file: "tests/measure-money.test.ts", env: "MEASURE_MONEY" },
  { file: "tests/measure-throughput.test.ts", env: "MEASURE_THROUGHPUT" },
  { file: "tests/measure-stone-age.test.ts", env: "MEASURE_STONE_AGE" },
  { file: "tests/measure-session-ai.test.ts", env: "MEASURE_SESSION_AI" },
];

let failed = 0;
for (const { file, env } of BENCHES) {
  process.stdout.write(`\n=== ${file} (${env}=1)\n`);
  const result = spawnSync(process.execPath, ["node_modules/vitest/vitest.mjs", "run", file], {
    stdio: "inherit",
    env: { ...process.env, [env]: "1" },
  });
  if (result.status !== 0) {
    failed += 1;
    process.stdout.write(`--- ${file} a échoué (code ${String(result.status)})\n`);
  }
}

if (failed > 0) {
  process.stdout.write(`\n${String(failed)} banc(s) sur ${String(BENCHES.length)} en échec.\n`);
  process.exit(1);
}
process.stdout.write(`\n${String(BENCHES.length)} bancs verts.\n`);
