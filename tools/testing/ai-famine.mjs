#!/usr/bin/env node
/**
 * AI famine loader (read-only): loads `ai-famine.ts` through Vite's SSR module
 * loader so the bench reads the project's own TypeScript and `@/` alias.
 *
 * Usage: node tools/testing/ai-famine.mjs [--ticks N] [--from A] [--to B]
 *        [--variant base|no-wear|small-growth|both] [--pass best|layered|all]
 *        [--getters managed|stock] [--json]
 */
import { createServer } from "vite";

const argv = process.argv.slice(2);
const server = await createServer({
  server: { middlewareMode: true },
  appType: "custom",
  logLevel: "error",
});
try {
  const bench = await server.ssrLoadModule("/tools/testing/ai-famine.ts");
  process.exitCode = bench.run(argv);
} finally {
  await server.close();
}
