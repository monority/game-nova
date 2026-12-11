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
    // loses a share of its stock to damp and rodents every tick, so the spoilage
    // rate is recomputed from a falling stock (Step167-bis: 0,2%/tick, so the
    // 1 200 the village ships read 2/tick and drop to 1/tick under 1 000) while
    // the line itself never changes kind.
    //
    // Step167: the village boots with no Center, and the alert block is silent
    // without an anchor — so the scenario places it first, as the player does.
    await page.evaluate(() => {
      const h = window.__nova!;
      const s = h.getState();
      // Step169 : le village part sans un grain. Le scénario mesure l'annonceur,
      // pas le kit : il remplit donc le grenier, sinon l'alerte de gaspillage
      // n'existe pas et la règle testée n'a rien à annoncer.
      s.resources.food = 1200;
      const free = (x: number, y: number) => {
        if (x < 0 || y < 0 || x >= s.world.width || y >= s.world.height) return false;
        const k = `${x},${y}`;
        if (s.world.blockedCells[k] || s.woodDeposits[k] || s.stoneDeposits[k]) return false;
        if (s.foodDeposits[k]) return false;
        return !Object.values(s.buildings).some((b) => b.x === x && b.y === y);
      };
      for (let y = 0; y < s.world.height; y++) {
        for (let x = 0; x < s.world.width; x++) {
          if (free(x, y) && h.command({ kind: "placeBuilding", type: "colonyCenter", x, y }).ok) return;
        }
      }
    });
    await page.getByRole("button", { name: "8x", exact: true }).click();
    const announcer = page.locator("[data-announcer='alerts']");
    const visual = page.locator("#stats [data-section='alerts']");
    // Wait for the COMPLETE kind set before capturing: the two persistent kinds
    // of a bare village are the spoiling granary and the discontent of a colony
    // with no beds (satisfaction 0). Capturing before both settled made the test
    // race the second announcement, not the rule.
    await expect(announcer).toContainText("Grenier :");
    await expect(announcer).toContainText("Village mécontent");
    // The observation window is BOUNDED, and the fixture is made stable inside
    // it (2026-12-10; 6 of 6 repeats were red before). Two causes, one shape:
    // the village has no producer, so the granary drains 5/tick and its
    // spoilage line only exists while the stock sits above the floor its rate
    // crosses — read seconds after the waits above it hovered at the boundary
    // and legitimately vanished, which is a KIND change, so the live region was
    // right to speak and the assertion was comparing against a stale list. The
    // fix tops the granary back to its cap (a whole unit of spoilage every
    // tick, no boundary to cross) and drops the clock to 1x so the whole window
    // spans two ticks instead of a second of 8x.
    await pause(page);
    await page.evaluate(() => {
      window.__nova!.getState().resources.food = 600;
    });
    // One tick at 1x so the panel is read on the refilled granary, not on the
    // render that preceded the refill.
    const before = await page.evaluate(() => window.__nova!.getState().tick);
    await page.getByRole("button", { name: "1x", exact: true }).click();
    await expect
      .poll(async () => page.evaluate(() => window.__nova!.getState().tick), { timeout: 5_000 })
      .toBeGreaterThan(before);
    await pause(page);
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
    await page.getByRole("button", { name: "1x", exact: true }).click();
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
    // Step179 L6: the nine toggles live behind one menu button.
    await page.locator("button[data-action='overlay-menu']").click();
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
