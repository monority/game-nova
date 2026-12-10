#!/usr/bin/env node
/**
 * One-off capture (2026-12-10, Step177): the palette's resource icons, the
 * player's material cells, and the same palette once Age 2 charges planks and
 * stone. Boots Vite on a private port, drives the shipped UI, writes PNGs.
 *
 * Usage: node tools/dev/capture-icons.mjs [--out test-results/captures]
 */
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";

const argv = process.argv.slice(2);
function arg(name, fallback) {
  const index = argv.indexOf("--" + name);
  return index >= 0 && index + 1 < argv.length ? argv[index + 1] : fallback;
}

const outDir = arg("out", "test-results/captures");
const port = 5291;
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

  mkdirSync(outDir, { recursive: true });
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(base + "/?empty=1");
  await page.waitForSelector("#player");
  await sleep(1500);

  const shot = async (name, locator) => {
    const target = locator ? page.locator(locator) : page;
    await target.screenshot({ path: `${outDir}/${name}.png` });
    console.log("wrote", `${outDir}/${name}.png`);
  };

  await shot("01-age1-full");
  await shot("02-age1-palette", "#controls");
  await shot("03-age1-materials", "#player");

  // Age 2 through the real UI: the door is injected as a scenario fact (the
  // journey in e2e/progression.spec.ts does the same), then the panel button.
  await page.evaluate(() => {
    const s = window.__nova.getState();
    s.population = 60;
    s.satisfaction = 100;
    s.satisfactionPalierTicks = 60;
    s.resources.money = 1500;
    s.resources.wood = 200;
    s.resources.planks = 40;
    s.resources.stone = 20;
  });
  await page.locator("button[data-action='advance-age']").click();
  await sleep(800);
  await shot("04-age2-palette", "#controls");
  await shot("05-age2-materials", "#player");
  // A hi-DPI crop of the row: at 1× a 12 px icon is a few pixels of colour,
  // which is not enough to judge whether the right SHAPE is on the right price.
  const zoom = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 3,
  });
  await zoom.goto(base + "/?empty=1");
  await zoom.waitForSelector("#player");
  await sleep(1200);
  await zoom.locator("#controls .nova-palette").screenshot({ path: `${outDir}/06-zoom-age1.png` });
  await zoom.evaluate(() => {
    const s = window.__nova.getState();
    s.population = 60;
    s.satisfaction = 100;
    s.satisfactionPalierTicks = 60;
    s.resources.wood = 200;
    s.resources.planks = 40;
    s.resources.stone = 20;
  });
  await zoom.locator("button[data-action='advance-age']").click();
  await sleep(600);
  await zoom.locator("#controls .nova-palette").screenshot({ path: `${outDir}/07-zoom-age2.png` });
  console.log("wrote zoom crops");

  console.log(
    "age after click:",
    await page.evaluate(() => window.__nova.getState().age),
  );
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
}
