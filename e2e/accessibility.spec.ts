import { expect, test } from "@playwright/test";
import { pause } from "./helpers.js";

/**
 * Tier2 accessibility regressions: visible keyboard focus, polite live
 * regions for command outcomes and alert-kind changes, Space on focused
 * buttons, and the overlay toggles (keyboard + no state mutation).
 */

test.describe("accessibility (Tier2)", () => {
  test("focus outline, Space acting on the focused button, and announced outcomes", async ({
    page,
  }) => {
    await page.goto("/");

    // the first Tab stop shows the focus ring
    await page.keyboard.press("Tab");
    const outline = await page.locator(":focus").evaluate((el) => {
      const s = getComputedStyle(el);
      return { style: s.outlineStyle, width: s.outlineWidth };
    });
    expect(outline.style).toBe("solid");
    expect(outline.width).toBe("2px");

    // Space on a focused button activates that button, not the global pause
    const before = await page.evaluate(() => window.__nova!.getState().tick);
    await page.getByRole("button", { name: "Sauver", exact: true }).focus();
    await page.keyboard.press("Space");
    await expect(page.locator(".nova-status")).toHaveText("Colonie sauvegardée.");
    await expect(page.locator("[data-announcer='status']")).toHaveText("Colonie sauvegardée.");
    await expect
      .poll(async () => page.evaluate(() => window.__nova!.getState().tick))
      .toBeGreaterThan(before);
  });

  test("alert announcements fire on kind changes, not every tick", async ({ page }) => {
    await page.goto("/?view=full"); // the visual alert block is the cockpit's
    // Scenario: a persistent alert whose NUMBERS change while its kind AND
    // severity stay stable. Since Step152 that is the granary: the shipped band
    // loses 3% of its stock to damp and rodents every tick, so the spoilage
    // rate is recomputed from a falling stock (it reads 2/tick, then 1/tick)
    // while the line itself never changes kind. Re-pinned 2026-12-04 (Step153):
    // the previous scenario injected a rising pollution, which the stone-age
    // opening cannot sustain — it owns no emitter (the workshop is Age 2) and
    // ships the park that absorbs 2/tick, so the value decayed to zero before
    // the alert could be read.
    await page.getByRole("button", { name: "8x", exact: true }).click();
    const announcer = page.locator("[data-announcer='alerts']");
    const visual = page.locator("#stats [data-section='alerts']");
    // Wait for the COMPLETE kind set before capturing. The water tank reaches
    // its cap in the same early ticks as the granary rate change, and that
    // arrival is itself a legitimate kind change (Step157): capturing before
    // it made the test race the tank, not the announcement rule. Measured
    // timeline (8x): granary alone at tick 4, then "Water storage full" from
    // tick 11 on, which re-announces once and then leaves both kinds stable.
    await expect(announcer).toContainText("Grenier :");
    await expect(announcer).toContainText("Citerne pleine");
    const [first, seen] = await page.evaluate(() => {
      const a = document.querySelector("[data-announcer='alerts']")?.textContent ?? "";
      const v = document.querySelector("#stats [data-section='alerts']")?.textContent ?? "";
      return [a.replace(/^Alertes : /, ""), v.trim()] as const;
    });
    expect(first).toContain("se gâte");
    // The world moves on: the spoilage rate is recomputed from the falling
    // stock and flips between 2/tick and 1/tick while kind AND severity stay
    // stable. Compare the VISUAL panel with its own previous text, never with
    // the announcer: the two surfaces use different separators, so a
    // cross-surface comparison "changes" without any number moving.
    await expect
      .poll(async () => ((await visual.textContent()) ?? "").trim(), { timeout: 5_000 })
      .not.toBe(seen);
    await pause(page); // freeze the numbers before reading them back
    // ...while the live region stayed silent: same kind, same severity -> no
    // re-announcement between ticks.
    expect(((await announcer.textContent()) ?? "").replace(/^Alertes : /, "")).toBe(first);
    expect(await announcer.textContent()).not.toContain("Alertes levées");
  });

  test("forecast rows open the drill-down; overlay toggles are keyboard-operable and inert", async ({
    page,
  }) => {
    await page.goto("/?view=full"); // forecast rows are the cockpit's
    await pause(page);

    // the forecast rows are real buttons, not clickable divs
    const foodRow = page.locator("#stats button[data-resource='food']");
    await expect(foodRow).toHaveCount(1);
    await foodRow.click();
    await expect(page.locator("#inspection")).toBeVisible();

    const before = await page.evaluate(() => JSON.stringify(window.__nova!.getState()));
    for (const mode of ["food", "water", "pollution", "logistics"] as const) {
      const button = page.locator(`button[data-action='overlay-${mode}']`);
      await button.focus();
      await page.keyboard.press("Enter");
      await expect(button).toHaveAttribute("data-active", "true");
      await expect(page.locator(".nova-status")).toHaveText(`Overlay : ${mode}`);
    }
    const after = await page.evaluate(() => JSON.stringify(window.__nova!.getState()));
    expect(after).toBe(before);

    // switching to none clears the sibling active markers
    await page.locator("button[data-action='overlay-none']").click();
    await expect(page.locator("button[data-action='overlay-pollution']")).not.toHaveAttribute(
      "data-active",
      "true",
    );
  });
});
