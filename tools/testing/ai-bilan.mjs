#!/usr/bin/env node
/**
 * AI bilan loader (read-only): loads `ai-bilan.ts` through Vite's SSR module
 * loader so the bench reads the project's own TypeScript and `@/` alias.
 *
 * Usage: node tools/testing/ai-bilan.mjs [--ticks N] [--getters managed|stock]
 *        [--opening d2|village] [--json]
 */
import { createServer } from "vite";

const argv = process.argv.slice(2);
const server = await createServer({
  server: { middlewareMode: true },
  appType: "custom",
  logLevel: "error",
});
try {
  const bench = await server.ssrLoadModule("/tools/testing/ai-bilan.ts");
  process.exitCode = bench.run(argv);
} finally {
  await server.close();
}