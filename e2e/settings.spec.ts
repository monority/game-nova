import { expect, test } from "@playwright/test";
import { pause } from "./helpers.js";

test.describe("NOVA settings", () => {
  test("reset saved colony: two-step confirmation, scoped delete, empty-slot report", async ({
    page,
  }) => {
    await page.goto("/");
    await pause(page);
    await page.evaluate(() => localStorage.setItem("dummy-game", "x"));
    await page.locator("button[data-action='save']").click();

    const reset = page.locator("button[data-action='reset-save']");
    const hasSave = () => page.evaluate(() => localStorage.getItem("nova-save") !== null);

    // first click only arms: label changes, slot untouched
    await reset.click();
    await expect(reset).toContainText("Confirmer l'effacement ?");
    expect(await hasSave()).toBe(true);

    // second click deletes this slot only
    await reset.click();
    await expect(reset).toContainText("Effacer la colonie sauvegardée");
    await expect(page.locator(".nova-status")).toContainText("Sauvegarde effacée.");
    expect(await hasSave()).toBe(false);
    expect(await page.evaluate(() => localStorage.getItem("dummy-game"))).toBe("x");

    // loading an empty slot says so instead of throwing
    await page.locator("button[data-action='load']").click();
    await expect(page.locator(".nova-status")).toContainText("Aucune colonie sauvegardée.");

    // resetting an already empty slot reports it and leaves the live game alone
    const popBefore = await page.evaluate(() => window.__nova!.getState().population);
    await reset.click();
    await reset.click();
    await expect(page.locator(".nova-status")).toContainText("Aucune colonie sauvegardée.");
    expect(await page.evaluate(() => window.__nova!.getState().population)).toBe(popBefore);
  });

  test("events toggle and frequency update game state and survive save/load", async ({ page }) => {
    await page.goto("/?view=full"); // events knobs live in the cockpit
    // runs unpaused: the first event spawns next tick
    const toggle = page.locator("button[data-action='events-toggle']");
    const frequency = page.locator("button[data-action='events-frequency']");
    await expect(toggle).toHaveText("Événements : non");
    await expect(frequency).toHaveText("Fréquence : normale");

    await toggle.click();
    await expect(toggle).toHaveText("Événements : oui");
    await expect(page.locator(".nova-status")).toContainText("Événements activés");
    await expect
      .poll(() => page.evaluate(() => window.__nova!.getState().eventsDrawn))
      .toBeGreaterThanOrEqual(1);

    await frequency.click(); // normal → frequent
    await expect(frequency).toHaveText("Fréquence : fréquente");
    const configured = await page.evaluate(() => window.__nova!.getState());
    expect(configured.eventsEnabled).toBe(true);
    expect(configured.eventFrequency).toBe("frequent");

    // events config lives in GameState (Step047): it survives save → reload → load
    await page.locator("button[data-action='save']").click();
    await page.reload();
    await pause(page);
    await page.locator("button[data-action='load']").click();
    const loaded = await page.evaluate(() => window.__nova!.getState());
    expect(loaded.eventsEnabled).toBe(true);
    expect(loaded.eventFrequency).toBe("frequent");
  });
});
