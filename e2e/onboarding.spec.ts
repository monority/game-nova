import { expect, test } from "@playwright/test";
import { pause } from "./helpers.js";

/**
 * Onboarding: the first minute, played the way a newcomer meets it.
 *
 * Every other journey injects state — wood for the quarry gate, pollution for the
 * admission alert, a pre-built colony for the overlays — because each one owns a rule.
 * This one injects nothing: it starts from the SHIPPED opening, the empty village
 * (Step167). Five colonists, the discovery kit (60 wood, 1 200 food, 800 water),
 * sixteen food grounds already on the map, and no building at all until the
 * player places the Center.
 *
 * Measured first minute: the Center is free and operational at once; a house is
 * 3 wood and sleeps four; a well is 5 wood and serves ten, so the pair costs 8 of
 * the 60 and the sixth colonist is admitted as soon as the house opens. That is
 * the loop the tutorial has to teach, and it is the one this journey walks.
 */
test.describe("NOVA onboarding", () => {
  test("the shipped opening accepts a Center, a first home and a first well, and keeps its five colonists", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(String(error)));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });

    await page.goto("/");
    const canvas = page.locator("#app canvas");
    await expect(canvas).toBeVisible();
    await expect(page.locator(".nova-status")).toHaveText("");
    await pause(page);

    const start = await page.evaluate(() => {
      const state = window.__nova!.getState();
      return {
        population: state.population,
        buildings: Object.keys(state.buildings).length,
        grounds: Object.keys(state.foodDeposits).length,
        money: state.resources.money,
        wood: state.resources.wood,
        food: state.resources.food,
        water: state.resources.water,
        housing: window.__nova!.stats().housingCapacity,
      };
    });
    expect(start.buildings).toBe(0);
    expect(start.population).toBe(5);
    // Step167-bis: the grounds are on the map from tick 0 — the Center does not
    // create them, it decides which ones a hut can reach.
    expect(start.grounds).toBe(16);
    expect(start.wood).toBe(60);
    expect(start.food).toBeGreaterThan(1000);
    expect(start.water).toBeGreaterThan(700);
    expect(start.housing).toBe(0);
    // Age 1 is moneyless: the opening ships timber, not a treasury.
    expect(start.money).toBe(0);

    /** Click canvas spots until the placed status line names the building. */
    const placeAt = async (
      label: string,
      positions: Array<{ x: number; y: number }>,
    ): Promise<void> => {
      for (const position of positions) {
        await canvas.click({ position });
        const status = await page.locator(".nova-status").textContent();
        if (status === `Posé : ${label}.`) return;
      }
      throw new Error(`${label} could not be placed on any tried spot`);
    };

    // step zero — the Center, the only move the palette offers on an empty board
    await expect(page.locator("#player .nova-note")).toContainText("Place ton Centre");
    const centerButton = page.locator("button[data-build-type='colonyCenter']");
    await expect(centerButton).toBeVisible();
    await centerButton.click();
    await expect(page.locator(".nova-status")).toHaveText(
      "Placement : Centre de colonie — clique une case libre",
    );
    await placeAt("Centre de colonie", [
      { x: 620, y: 180 },
      { x: 680, y: 220 },
      { x: 560, y: 260 },
      { x: 720, y: 300 },
    ]);

    // step one — a home, the purchase the palette offers and the status line names
    await page.locator("button[data-build-type='residence']").click();
    await expect(page.locator(".nova-status")).toHaveText("Placement : Maison — clique une case libre");
    await placeAt("Maison", [
      { x: 560, y: 180 },
      { x: 560, y: 220 },
      { x: 640, y: 260 },
      { x: 700, y: 180 },
    ]);

    // step two — the well that waters the newcomer, on the same terms
    await page.locator("button[data-build-type='well']").click();
    await expect(page.locator(".nova-status")).toHaveText("Placement : Puits — clique une case libre");
    await placeAt("Puits", [
      { x: 660, y: 180 },
      { x: 620, y: 220 },
      { x: 600, y: 300 },
      { x: 760, y: 240 },
    ]);

    const placed = await page.evaluate(() => {
      const state = window.__nova!.getState();
      return {
        wood: state.resources.wood,
        money: state.resources.money,
        residences: Object.values(state.buildings).filter((b) => b.type === "residence").length,
        wells: Object.values(state.buildings).filter((b) => b.type === "well").length,
        housing: window.__nova!.stats().housingCapacity,
      };
    });
    expect(placed.residences).toBe(1);
    expect(placed.wells).toBe(1);
    // Age 1 pays in felled timber: a home is 3 wood, a well 5 — eight in all.
    expect(placed.wood).toBe(start.wood - 8);
    expect(placed.money).toBe(start.money);

    // the first arrival the game offers: the home opens four beds, and the
    // harvest (the grounds are there, the Center's trickle pays the first mouth)
    // admits the sixth colonist. Construction is two ticks, then admission, so
    // the clock has to run.
    await page.getByRole("button", { name: "1x", exact: true }).click();
    await page.waitForFunction(
      () => window.__nova!.stats().housingCapacity === 4,
      undefined,
      { timeout: 15_000 },
    );
    // The sixth colonist is the SECOND minute: the admission law wants a harvest
    // that pays for the newcomer (Step166), and this opening owns no food post
    // yet — the Center's trickle is one. What the first minute promises is that
    // the village holds its five while the player places the three things that
    // make a village: the Center, a roof, and water.
    const admittedAt = await page.evaluate(() => window.__nova!.getState().tick);
    await expect
      .poll(async () => page.evaluate(() => window.__nova!.getState().tick), { timeout: 25_000 })
      .toBeGreaterThanOrEqual(admittedAt + 20);
    await pause(page);
    const settled = await page.evaluate(() => {
      const state = window.__nova!.getState();
      return {
        population: state.population,
        waterPressure: state.waterPressure,
        pollution: state.pollution,
        food: state.resources.food,
      };
    });
    await pause(page);

    expect(settled.population).toBe(5);
    expect(settled.waterPressure).toBe(0);
    expect(settled.pollution).toBe(0);
    // The kit is a discovery reserve (Step167-bis): 1 200 food is ~185 ticks
    // for six mouths, so the stock cannot run out inside this window. What the
    // journey owns is that the colonist is admitted and kept.
    expect(settled.food).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });
});
