#!/usr/bin/env node
/**
 * One-off capture (2026-12-10, Step177): load a colony saved by the bench AI and
 * photograph it, so "the AI played" is something you can look at instead of a
 * line of numbers. Pair it with a save written by `playGame` + `saveToString`.
 *
 * Usage: node tools/dev/capture-ai-colony.mjs [--save path] [--out dir]
 */
import { spawn } from "node:child_process";
import { readFileSync, mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";

const argv = process.argv.slice(2);
function arg(name, fallback) {
  const index = argv.indexOf("--" + name);
  return index >= 0 && index + 1 < argv.length ? argv[index + 1] : fallback;
}

const savePath = arg("save", "playtest/artifacts/ai-colony.json");
const outDir = arg("out", "test-results/captures");
const port = 5292;
const base = `http://127.0.0.1:${port}`;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let serverLog = "";
const server = spawn(
  "./node_modules/.bin/vite",
  ["--port", String(port), "--strictPort", "--host", "127.0.0.1"],
  { stdio: ["ignore", "pipe", "pipe"] },
);
server.stdout.on("data", (chunk) => (serverLog += chunk));
server.stderr.on("data", (chunk) => (serverLog += chunk));

let browser = null;
try {
  const deadline = Date.now() + 40_000;
  let ready = false;
  while (!ready && Date.now() < deadline) {
    try {
      const response = await fetch(base, { signal: AbortSignal.timeout(1000) });
      ready = response.ok;
    } catch {
      await sleep(250);
    }
  }
  if (!ready) throw new Error("vite never answered:\n" + serverLog);

  const colony = readFileSync(savePath, "utf8");
  mkdirSync(outDir, { recursive: true });
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(base + "/?empty=1");
  await page.waitForSelector("#player");
  await page.evaluate((text) => window.localStorage.setItem("nova-save", text), colony);
  await page.getByRole("button", { name: "Charger" }).click();
  await sleep(1500);
  await page.getByRole("button", { name: "pause" }).click();
  await sleep(600);

  const state = await page.evaluate(() => {
    const s = window.__nova.getState();
    return { age: s.age, population: s.population, buildings: Object.keys(s.buildings).length };
  });
  console.log("loaded colony:", JSON.stringify(state));
  await page.screenshot({ path: `${outDir}/08-ai-colony.png` });
  await page.locator("#player").screenshot({ path: `${outDir}/09-ai-player.png` });
  console.log("wrote", `${outDir}/08-ai-colony.png`, `${outDir}/09-ai-player.png`);
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
}
