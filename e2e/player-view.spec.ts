import { expect, test } from "@playwright/test";
import { pause } from "./helpers.js";

/**
 * Player screen (Step144): the game opens on the facts a colonist-settler
 * reads, grouped by question, and the cockpit lives one button (or
 * `?view=full`) away. The panel is built from its own whitelist, so these
 * checks guard that no cockpit row can appear on the player surface.
 */
test.describe("NOVA player view", () => {
  test("shows the six player questions, not the cockpit instrumentation, without scrolling", async ({
    page,
  }) => {
    await page.goto("/");
    await pause(page);

    const player = page.locator("#player");
    await expect(player).toBeVisible();
    await expect(page.locator("#stats")).toBeHidden();

    // time
    await expect(page.locator("#resources .nova-res-season")).toHaveText(
      /(Printemps|Été|Automne|Hiver) · \d+ ticks restants/,
    );

    // people and survival stay on the player screen. Step179 L6: the workforce
    // row waits for a workplace, and air for the age that counts it (Age 2).
    for (const label of ["Population", "Nourriture", "Saison maigre", "Eau"]) {
      await expect(player.locator(".nova-row", { hasText: label }).first()).toBeVisible();
    }
    await expect(player.locator(".nova-row", { hasText: "Ouvriers" })).toBeHidden();
    await expect(player.locator(".nova-row", { hasText: "Air" })).toBeHidden();
    // no beds yet: the headcount, not "5 / 0"
    const populationValue = player.locator(".nova-row", { hasText: "Population" }).first().locator("span").nth(1);
    await expect(populationValue).toHaveText(/^\d+$/);

    // stocks moved to the strip (Step178), still each with its icon and name
    const strip = page.locator("#resources");
    for (const material of ["Bois", "Pierre", "Planches", "Outils", "Nourriture", "Eau", "Argent"]) {
      const cell = strip.locator(".nova-res", { hasText: material });
      await expect(cell).toBeVisible();
      await expect(cell.locator(".nova-icon")).toBeVisible();
    }
    // cockpit-only instrumentation is absent from the DOM, not merely hidden
    const text = await player.innerText();
    for (const noise of [
      "Tick",
      "Recettes/tick",
      "Entretien/tick",
      "émise/tick",
      "absorbée/tick",
      "blocage admission",
      "prochaine facture",
      "pression",
    ]) {
      expect(text).not.toContain(noise);
    }

    // simulation knobs are not part of the player screen
    await expect(page.locator("button[data-action='events-toggle']")).toBeHidden();
    await expect(page.locator("button[data-action='events-frequency']")).toBeHidden();

    // the panel fits: a player must not have to scroll for a warning
    const box = await player.evaluate((element) => ({
      scroll: element.scrollHeight,
      client: element.clientHeight,
    }));

    expect(box.scroll).toBeLessThanOrEqual(box.client + 1);
  });

  test("the nine layers live behind one button that names the active one", async ({ page }) => {
    await page.goto("/?view=full");
    await pause(page);

    const menu = page.locator("button[data-action='overlay-menu']");
    const staffing = page.locator("button[data-action='overlay-staffing']");
    await expect(menu).toHaveText("Calques");
    await expect(staffing).toBeHidden();

    await menu.click();
    await expect(menu).toHaveAttribute("aria-expanded", "true");
    await expect(staffing).toBeVisible();
    await staffing.click();
    await expect(menu).toHaveText("Calques · Emploi");
    await expect(menu).toHaveAttribute("data-filtered", "true");

    // folding the row keeps the active layer signalled on the closed button
    await menu.click();
    await expect(staffing).toBeHidden();
    await expect(menu).toHaveText("Calques · Emploi");
    expect(await page.evaluate(() => window.__nova!.overlay())).toBe("staffing");
  });

  test("one button to the cockpit and back, remembered across visits", async ({ page }) => {
    await page.goto("/");
    await pause(page);

    await page.locator("button[data-action='view-full']").click();
    await expect(page.locator("#stats")).toBeVisible();
    await expect(page.locator("#player")).toBeHidden();
    await expect(page.locator("#stats")).toContainText("Recettes/tick");
    await expect(page.locator("button[data-action='events-toggle']")).toBeVisible();

    await page.locator("button[data-action='view-player']").click();
    await expect(page.locator("#player")).toBeVisible();
    await expect(page.locator("#stats")).toBeHidden();

    // the choice is remembered without the query parameter
    await page.reload();
    await expect(page.locator("#player")).toBeVisible();

    // and an explicit link always wins (shared URL reads the same for both)
    await page.goto("/?view=full");
    await expect(page.locator("#stats")).toBeVisible();
    await expect(page.locator("#player")).toBeHidden();
  });
});
