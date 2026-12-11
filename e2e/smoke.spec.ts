import { expect, test } from "@playwright/test";
import { pause, waitForTick } from "./helpers.js";

test.describe("NOVA smoke", () => {
  test("boots, advances, tracks resize, and carries the stat surface", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(String(error)));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });

    await page.goto("/?view=full"); // the shipped cockpit surface
    const canvas = page.locator("#app canvas");
    await expect(canvas).toBeVisible();
    await expect(page.locator("#stats")).toBeVisible();
    await expect(page.locator("#ui button[data-build-type='residence']")).toBeVisible();

    await waitForTick(page, 3);
    await pause(page);

    // day-0 invariants (Step167, 2026-12-08): the shipped game boots on the
    // EMPTY village — no building at all until the player places the Center,
    // five colonists and the starting kit. The old line pinned the D2 colony
    // (ten colonists in ten homes), which is no longer what the game ships.
    const state = await page.evaluate(() => window.__nova!.getState());
    expect(state.tick).toBeGreaterThanOrEqual(3);
    expect(Object.keys(state.buildings)).toHaveLength(0);
    expect(state.population).toBe(5);
    // Step169 : le kit ne ships plus de bois — le camp de bûcherons est gratuit,
    // et le Centre ramasse la première bûche de sa clairière.
    expect(state.resources.wood).toBe(0);
    // Age 1 is the stone age (owner, 2026-12-04): no treasury, no taxes and no
    // upkeep — money starts at 0 and the opening neither earns nor spends any.
    // Re-pinned 2026-12-04 (Step153): this asserted "10 taxes beat upkeep" from
    // the money era, which no longer exists before Age 2.
    expect(state.resources.money).toBe(0);
    expect(state.resources.planks).toBe(0); // planks need the workshop (Age 2)
    // Step169 : rien à manger au tick 3 non plus — la nourriture se ramasse, et
    // la jauge de satisfaction dit le manque sans tuer personne.
    expect(state.resources.food).toBe(0);

    // Step065: the market left with the money trade — no palette entry at any age
    await expect(page.locator("button[data-build-type='market']")).toHaveCount(0);

    // the stat surface names the money model and no pre-money field resurrects
    const text = await page.locator("#stats").innerText();
    for (const label of [
      "Argent",
      "Recettes/tick",
      "Entretien/tick",
      "Net argent/tick",
      "Planches",
    ]) {
      expect(text).toContain(label);
    }
    expect(text).not.toContain("storageCapacity");
    expect(text).not.toContain("netMaterial");
    // Step057: the workforce ratio is a permanent stat row, never an alert
    expect(text).toMatch(/\d+ \/ \d+ occupés/);
    expect(text).not.toContain("Ouvriers :");

    // the renderer follows its container through a real resize
    for (const size of [
      { width: 900, height: 600 },
      { width: 1280, height: 720 },
    ]) {
      await page.setViewportSize(size);
      await expect
        .poll(
          async () => {
            const box = await canvas.boundingBox();
            if (!box) return Number.POSITIVE_INFINITY;
            return Math.abs(box.width - size.width) + Math.abs(box.height - size.height);
          },
          { timeout: 5_000 },
        )
        .toBeLessThanOrEqual(1);
    }

    expect(errors).toEqual([]);
  });

  // La palette range ses cartes en deux sections nommées et la route y entre
  // (2026-12-11). Ce que le joueur lit est aussi ce que la barre mesure : les
  // deux rangées doivent tenir AU-DESSUS de la rangée des calques.
  test("keeps the build menu in two named sections, road included", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("/?view=full");
    const palette = page.locator("#controls .nova-palette");
    await expect(palette).toBeVisible();

    await expect(
      palette.locator("[data-palette-group='living']"),
    ).toHaveText("Habitat & survie");
    await expect(
      palette.locator("[data-palette-group='industry']"),
    ).toHaveText("Production & logistique");

    const order = await palette.locator("button").evaluateAll((buttons) =>
      buttons.map((b) => (b as HTMLElement).dataset.buildType ?? "road"),
    );
    expect(order).toEqual([
      "colonyCenter",
      "residence",
      "gatheringHut",
      "farm",
      "well",
      "park",
      "lumberCamp",
      "quarry",
      "workshop",
      "warehouse",
      "road",
    ]);

    const road = page.locator(".nova-palette [data-road]");
    await expect(road).toHaveCount(1);
    await expect(page.locator(".nova-tools [data-road]")).toHaveCount(0);
    await expect(road).toContainText("Route");

    const boxes = await page.evaluate(() => {
      const rect = (selector: string) =>
        document.querySelector(selector)!.getBoundingClientRect();
      return {
        palette: rect(".nova-palette").bottom,
        overlays: rect(".nova-overlay-row").top,
        scroll: document.querySelector(".nova-palette")!.scrollHeight,
        client: document.querySelector(".nova-palette")!.clientHeight,
      };
    });
    expect(boxes.palette).toBeLessThanOrEqual(boxes.overlays);
    expect(boxes.scroll).toBeLessThanOrEqual(boxes.client + 1);
  });
});
