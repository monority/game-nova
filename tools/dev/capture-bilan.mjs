#!/usr/bin/env node
/**
 * One-off capture (Step158 lot C): boots the app, plays the Age-1 gate through
 * the real UI and photographs the objective banner while the age's bilan is on
 * screen, then the same banner after the passage to Age 2.
 *
 * Usage: node tools/dev/capture-bilan.mjs [--out test-results/captures]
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
const port = 5290;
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
  if (!ready) throw new Error("vite did not answer\n" + serverLog.slice(-800));

  browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
  });
  const errors = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(String(error)));

  await page.goto(base, { waitUntil: "load" });
  await page.waitForFunction(() => Boolean(window.__nova), null, { timeout: 20_000 });
  await page.getByRole("button", { name: "pause", exact: true }).click();

  // Same fixture as e2e/progression.spec.ts: four houses (12 wood) and the two
  // Age-1 techs (20 wood), treasury for Age 2, food for the gate.
  const built = await page.evaluate(() => {
    const h = window.__nova;
    const s = h.getState();
    s.resources.money = 1500;
    s.resources.wood = 40;
    s.resources.planks = 5;
    s.resources.food = 160;
    s.resources.water = 60;
    s.population = 14;
    const key = (x, y) => `${x},${y}`;
    const free = (x, y) => {
      if (x < 0 || y < 0 || x >= s.world.width || y >= s.world.height) return false;
      const k = key(x, y);
      if (s.world.blockedCells[k]) return false;
      if (s.woodDeposits[k] || s.stoneDeposits[k]) return false;
      if (Object.values(s.buildings).some((b) => b.x === x && b.y === y)) return false;
      if (Object.values(s.roads).flatMap((r) => r.cells).includes(k)) return false;
      return true;
    };
    let homes = 0;
    for (let y = 0; y < s.world.height && homes < 4; y++) {
      for (let x = 0; x < s.world.width && homes < 4; x++) {
        if (!free(x, y)) continue;
        if (h.command({ kind: "placeBuilding", type: "residence", x, y }).ok) homes++;
      }
    }
    return { homes };
  });
  if (built.homes !== 4) throw new Error("only " + built.homes + "/4 houses placed");

  await page.getByRole("button", { name: "8x", exact: true }).click();
  await page.waitForFunction(() => window.__nova.getState().tick >= 6, null, { timeout: 30_000 });
  await page.getByRole("button", { name: "pause", exact: true }).click();

  const pausedAt = await page.evaluate(() => window.__nova.getState().tick);
  await page.evaluate(() => {
    window.__nova.getState().resources.food = 180;
  });
  await page.getByRole("button", { name: "1x", exact: true }).click();
  await page.waitForFunction((tick) => window.__nova.getState().tick > tick, pausedAt, {
    timeout: 10_000,
  });
  await page.getByRole("button", { name: "pause", exact: true }).click();

  for (const tech of ["cropRotation", "masonry"]) {
    await page.locator(`button[data-action='research-${tech}']`).click();
  }

  await page.waitForFunction(
    () => document.querySelector("#objective")?.textContent?.includes("Bilan de l'âge 1"),
    null,
    { timeout: 10_000 },
  );
  // Let the panels repaint for the frame the still is taken from.
  await sleep(300);

  mkdirSync(outDir, { recursive: true });
  const shots = {
    door: `${outDir}/step158-door-age1.png`,
    banner: `${outDir}/step158-banner-bilan.png`,
    progression: `${outDir}/step158-progression-door.png`,
    next: `${outDir}/step158-age2-after.png`,
  };
  await page.screenshot({ path: shots.door });
  await page.locator("#objective").screenshot({ path: shots.banner });
  await page.locator("#progression").screenshot({ path: shots.progression });

  const bilanText = await page.locator(".nova-objective-bilan").textContent();
  const metrics = await page.locator("#objective").evaluate((el) => {
    const bilan = el.querySelector(".nova-objective-bilan");
    const style = window.getComputedStyle(bilan);
    const lineHeight = parseFloat(style.lineHeight);
    const withBilan = el.getBoundingClientRect().height;
    const bilanHeight = bilan.getBoundingClientRect().height;
    bilan.hidden = true;
    const withoutBilan = el.getBoundingClientRect().height;
    bilan.hidden = false;
    return {
      overflow: el.scrollWidth - el.clientWidth,
      width: el.getBoundingClientRect().width,
      withBilan,
      withoutBilan,
      added: withBilan - withoutBilan,
      bilanHeight,
      lineHeight,
      lines: Math.round(bilanHeight / lineHeight),
    };
  });

  await page.locator("button[data-action='advance-age']").click();
  await page.waitForFunction(() => window.__nova.getState().age === 2, null, { timeout: 10_000 });
  await sleep(300);
  await page.screenshot({ path: shots.next });
  const bilanAfter = await page.locator("#objective").textContent();

  console.log(
    JSON.stringify(
      {
        ok: errors.length === 0,
        errors,
        tick: await page.evaluate(() => window.__nova.getState().tick),
        bilanText,
        metrics,
        bilanGone: !bilanAfter.includes("Bilan de l'âge 1"),
        shots,
      },
      null,
      2,
    ),
  );
} catch (error) {
  console.error(String(error));
  console.error(serverLog.slice(-1500));
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
}
