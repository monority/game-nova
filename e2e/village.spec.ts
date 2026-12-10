import { expect, test } from "@playwright/test";
import { pause } from "./helpers.js";

/**
 * The village start (Step167), played the way it ships: the board is EMPTY, the
 * palette offers exactly one first move, and the words name it. The unit tests
 * prove the law; this journey proves a player can take it through the canvas.
 */
test.describe("NOVA village start", () => {
  test("an empty village names the Center and accepts it on the canvas", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(String(error)));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });

    await page.goto("/");
    const canvas = page.locator("#app canvas");
    await expect(canvas).toBeVisible();

    await page.locator("button[data-action='scenario-village']").click();
    await pause(page);

    const start = await page.evaluate(() => {
      const state = window.__nova!.getState();
      return {
        buildings: Object.keys(state.buildings).length,
        grounds: Object.keys(state.foodDeposits).length,
        population: state.population,
        wood: state.resources.wood,
        food: state.resources.food,
        water: state.resources.water,
      };
    });
    expect(start.buildings).toBe(0);
    // Step167-bis: the food is ON THE MAP from tick 0 (16 grounds of 2 000),
    // not seeded by the Center — the Center only decides which ones a hut can
    // reach. The board is rich and empty; nothing is placed.
    expect(start.grounds).toBe(16);
    expect(start.population).toBe(5);
    // Step169 : on part de RIEN. Pas un bois, pas une nourriture, pas une
    // goutte : le camp de bûcherons est gratuit, et les 600 de grenier et de
    // citerne sont des plafonds (une saison à la population de la porte), pas
    // un stock.
    expect(start.wood).toBe(0);
    expect(start.food).toBe(0);
    expect(start.water).toBe(0);

    // The first move is named, and it is one act.
    // The note lives in both panels (player screen and cockpit), so the visible
    // one is the assertion: the player screen is the shipped view.
    await expect(page.locator("#player .nova-note")).toContainText("Place ton Centre");
    const centerButton = page.locator("button[data-build-type='colonyCenter']");
    await expect(centerButton).toBeVisible();

    await centerButton.click();
    await expect(page.locator(".nova-status")).toHaveText("Placement : Centre de colonie — clique une case libre");

    // The board is framed, not blank: try a few screen spots until one is a
    // legal cell (terrain and deposits are refusals, not bugs).
    let placed = false;
    for (const position of [
      { x: 620, y: 180 },
      { x: 680, y: 220 },
      { x: 560, y: 260 },
      { x: 720, y: 300 },
    ]) {
      await canvas.click({ position });
      placed = await page.evaluate(() => "colony-center" in window.__nova!.getState().buildings);
      if (placed) break;
    }
    expect(placed).toBe(true);
    await expect(page.locator(".nova-status")).toHaveText("Posé : Centre de colonie.");

    const after = await page.evaluate(() => {
      const state = window.__nova!.getState();
      const center = state.buildings["colony-center"]!;
      return {
        status: center.status,
        grounds: Object.keys(state.foodDeposits).length,
        wood: state.resources.wood,
        noteHidden: document.querySelector<HTMLElement>("#stats .nova-note")?.hidden ?? true,
        centerOffered:
          document.querySelector<HTMLButtonElement>("button[data-build-type='colonyCenter']")
            ?.hidden === false,
      };
    });
    // Operational at once and free. Step167-bis: placing it seeds NOTHING — the
    // 16 grounds were already on the map — so the count must not move; what the
    // cell decides is which grounds a hut placed around the square can reach.
    expect(after.status).toBe("operational");
    expect(after.grounds).toBe(16);
    // La pose du Centre ne coûte rien et le kit n'apporte pas de bois : le
    // stock reste à zéro (Step169).
    expect(after.wood).toBe(0);
    // One anchor per colony: the offer leaves the palette, and the note goes.
    expect(after.centerOffered).toBe(false);
    expect(after.noteHidden).toBe(true);

    expect(errors).toEqual([]);
  });
});
