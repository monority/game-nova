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
    await expect(player.locator(".nova-player-clock")).toHaveText(
      /(Spring|Summer|Autumn|Winter) · \d+ ticks left/,
    );

    // people, survival, materials, money
    for (const label of ["Population", "Workers", "Food", "Lean season", "Water", "Air", "Money"]) {
      await expect(player.locator(".nova-row", { hasText: label }).first()).toBeVisible();
    }
    for (const material of ["Wood", "Stone", "Planks", "Tools"]) {
      await expect(player.locator(".nova-player-cell", { hasText: material })).toBeVisible();
    }
    // the workforce wording the player already knows
    await expect(player).toContainText(/\d+ \/ \d+ staffed/);

    // cockpit-only instrumentation is absent from the DOM, not merely hidden
    const text = await player.innerText();
    for (const noise of [
      "Tick",
      "Revenue/tick",
      "Maintenance/tick",
      "taxes",
      "commerce",
      "emitted/tick",
      "absorption",
      "admission block",
      "next bill",
      "pressure",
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

  test("one button to the cockpit and back, remembered across visits", async ({ page }) => {
    await page.goto("/");
    await pause(page);

    await page.locator("button[data-action='view-full']").click();
    await expect(page.locator("#stats")).toBeVisible();
    await expect(page.locator("#player")).toBeHidden();
    await expect(page.locator("#stats")).toContainText("Revenue/tick");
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
