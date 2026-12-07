#!/usr/bin/env node
/**
 * Lot D measurement bench loader (read-only).
 *
 * Loads `measure-lot-d.ts` through Vite's SSR module loader, the same way
 * `tools/agent/run.mjs` loads `play.ts`, so the bench reads the project's own
 * TypeScript sources and the `@/` alias without a build step.
 *
 * Usage: node tools/testing/measure-lot-d.mjs [--json]
 */
import { createServer } from "vite";

const argv = process.argv.slice(2);
const server = await createServer({
  server: { middlewareMode: true },
  appType: "custom",
  logLevel: "error",
});
try {
  const bench = await server.ssrLoadModule("/tools/testing/measure-lot-d.ts");
  process.exitCode = bench.run(argv);
} finally {
  await server.close();
}
