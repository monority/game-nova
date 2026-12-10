#!/usr/bin/env node
/**
 * Age-1 loader (read-only): loads `ai-age1.ts` through Vite's SSR module loader
 * so the bench reads the project's own TypeScript and `@/` alias.
 *
 * Usage: node tools/testing/ai-age1.mjs [--ticks N] [--json]
 */
import { createServer } from "vite";

const argv = process.argv.slice(2);
const server = await createServer({
  server: { middlewareMode: true },
  appType: "custom",
  logLevel: "error",
});
try {
  const bench = await server.ssrLoadModule("/tools/testing/ai-age1.ts");
  process.exitCode = bench.run(argv);
} finally {
  await server.close();
}
