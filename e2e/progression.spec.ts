import { expect, test } from "@playwright/test";
import { pause, waitForTick } from "./helpers.js";

test.describe("NOVA progression", () => {
  test("age progression loop: Age 1 → 2 → 3 through the progression panel", async ({ page }) => {
    // Step036: closes the Step035 gap ("no journey reaches Age 3 through
    // the UI yet"). Scenario resources (treasury, workforce, planks) are
    // set via the diagnostics surface like every other journey; every
    // milestone gate and transition goes through the real UI: research
    // buttons, advance buttons. Step065 removed the market milestone.
    //
    // Step154 (2026-12-05) re-pinned the Age-1 gate: it asks for the age's
    // own village — 14 colonists, 24 operational buildings, 100 food and TWO
    // technologies — and `tradeRoutes` is an Age-2 technology now (it earns
    // money, which does not exist in Age 1). The scene setup therefore builds
    // the four extra houses and funds the granary, and the research loop is
    // the two Age-1 discoveries.
    await page.goto("/");
    await pause(page);

    // --- scenario setup: houses and timber for the two Age-1 techs (10+10),
    // treasury for the Age-2 ones, planks for one Age-2 house, a granary that
    // survives the warm-up ticks, and the population the Age-1 door asks for.
    const built = await page.evaluate(() => {
      const h = window.__nova!;
      const s = h.getState();
      s.resources.money = 1500;
      // Age 1 buys knowledge with work, not money (owner, 2026-12-04): the two
      // Age-1 technologies cost 20 wood in all, and the four extra houses cost
      // 12 more; the opening ships 12.
      s.resources.wood = 40;
      s.resources.planks = 5;
      s.resources.food = 160;
      s.resources.water = 60;
      s.population = 14;
      const key = (x: number, y: number) => `${x},${y}`;
      const free = (x: number, y: number) => {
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
      return { ok: homes === 4, homes };
    });
    expect(built.ok).toBe(true);

    // Construction is two ticks: the buildings row counts OPERATIONAL
    // buildings, so the door is still shut until they land.
    await page.getByRole("button", { name: "8x", exact: true }).click();
    await waitForTick(page, 6);
    await pause(page);

    // The warm-up at 8x runs past the 2-tick construction, and the colony eats
    // through the granary set at boot (measured 2026-12-06: 45 food at tick 19
    // where the door asks 100). Top the fixture up AFTER the pause instead of
    // racing the clock, then run exactly one tick so the panels repaint; the
    // gate is untouched — it still needs food >= 100.
    const pausedAt = await page.evaluate(() => window.__nova!.getState().tick);
    await page.evaluate(() => {
      window.__nova!.getState().resources.food = 180;
    });
    await page.getByRole("button", { name: "1x", exact: true }).click();
    await page.waitForFunction((tick) => window.__nova!.getState().tick > tick, pausedAt, {
      timeout: 10_000,
    });
    await pause(page);

    // --- Age 1: panel shows the age's village gate; advance hidden until the
    // two technologies are researched ---
    await expect(page.locator("#progression")).toContainText("Age of Founding (Age 1)");
    await expect(page.locator("#progression")).toContainText("Population 14");
    await expect(page.locator("#progression")).toContainText("24 operational buildings");
    await expect(page.locator("#progression")).toContainText("Food 100");
    await expect(page.locator("#progression")).toContainText("2 technologies researched");
    await expect(page.locator("button[data-action='advance-age']")).toHaveCount(0);

    // Step155 lot A: the objective banner states the age's promise and the
    // door's state on the player screen (the four rows live in #progression).
    const objective = page.locator("#objective");
    await expect(objective).toContainText("Tiens ta colonie jusqu'à l'Âge de l'Expansion.");
    await expect(objective).toContainText("Porte de l'âge 2 · encore 1 jalon.");

    // research 2 age-1 technologies via the panel (UI)
    for (const tech of ["cropRotation", "masonry"]) {
      await page.locator(`button[data-action='research-${tech}']`).click();
    }
    expect(await page.evaluate(() => window.__nova!.getState().researchedTechs.length)).toBe(2);

    // --- advance to Age 2 via the panel button (UI) ---
    await expect(objective).toContainText("Porte ouverte — passe à l'âge 2.");
    // Step158 lot C: the open door carries the age's bilan — the contract's
    // "every colonist they started with" is read on screen, not only written.
    // The fixture grew the colony by hand, so the baseline is the opening's ten.
    await expect(objective).toContainText("Bilan de l'âge 1");
    await expect(objective).toContainText("10/10 colons gardés");
    // The banner is clamp(220px, …, 340px): the bilan must wrap inside it, not
    // push the panel wider than its column.
    const overflow = await objective.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(overflow, "the bilan overflows the banner horizontally").toBeLessThanOrEqual(0);
    const advance1 = page.locator("button[data-action='advance-age']");
    await expect(advance1).toBeVisible();
    await advance1.click();
    // The bilan belongs to the age that just ended: the new age's door is shut.
    await expect(objective).not.toContainText("Bilan de l'âge 1");
    expect(await page.evaluate(() => window.__nova!.getState().age)).toBe(2);
    await expect(page.locator("#progression")).toContainText("Age of Expansion (Age 2)");
    // Age-2 set renders (four Step021 dimensions, no market since Step065)
    await expect(page.locator("#progression")).toContainText("5 technologies researched");
    await expect(page.locator("#progression")).not.toContainText("operational market");
    // gate: all four required — advance hidden until the age-2 techs land
    await expect(page.locator("button[data-action='advance-age']")).toHaveCount(0);

    // --- Age 2: the fifteenth colonist needs a house, and from Age 2 a house
    // is paid in planks (3), not in timber. The gate counts housing slots, so
    // the house must be operational and the colony must really admit. ---
    await page.evaluate(() => {
      const h = window.__nova!;
      const s = h.getState();
      const key = (x: number, y: number) => `${x},${y}`;
      const free = (x: number, y: number) => {
        if (x < 0 || y < 0 || x >= s.world.width || y >= s.world.height) return false;
        const k = key(x, y);
        if (s.world.blockedCells[k] || s.woodDeposits[k] || s.stoneDeposits[k]) return false;
        if (Object.values(s.buildings).some((b) => b.x === x && b.y === y)) return false;
        if (Object.values(s.roads).flatMap((r) => r.cells).includes(k)) return false;
        return true;
      };
      for (let y = 0; y < s.world.height; y++) {
        for (let x = 0; x < s.world.width; x++) {
          if (!free(x, y)) continue;
          if (h.command({ kind: "placeBuilding", type: "residence", x, y }).ok) return;
        }
      }
    });
    // Admission is one colonist per tick once the bed lands; at 8x the single
    // injected granary is eaten before the assertions read it (measured
    // 2026-12-06: 0 food, 12/15 colonists at the Age-2 gate). Grow at 1x so the
    // wait cannot overshoot the stock it is measuring.
    await page.getByRole("button", { name: "1x", exact: true }).click();
    await page.waitForFunction(() => window.__nova!.getState().population >= 15, undefined, {
      timeout: 30_000,
    });
    await pause(page);

    // --- research the three age-2 technologies via the panel (UI) ---
    for (const tech of ["irrigation", "deepMining", "tradeRoutes"]) {
      await page.locator(`button[data-action='research-${tech}']`).click();
    }
    expect(await page.evaluate(() => window.__nova!.getState().researchedTechs.length)).toBe(5);

    // --- advance to Age 3 via the panel button (UI) ---
    const advance2 = page.locator("button[data-action='advance-age']");
    await expect(advance2).toBeVisible();
    await advance2.click();
    expect(await page.evaluate(() => window.__nova!.getState().age)).toBe(3);

    // --- Age 3 renders: name, all four prosperity milestones, values ---
    const panel = page.locator("#progression");
    await expect(panel).toContainText("Age of Prosperity (Age 3)");
    await expect(panel).toContainText("Population 20");
    await expect(panel).toContainText("Food 75");
    await expect(panel).toContainText("30 operational buildings");
    // Step104: the row reads housing SLOTS, not houses — ten level-1 houses
    // are ten beds, so the panel says "20 housing" and the value below is 10.
    await expect(panel).toContainText("20 housing");
    // current values against thresholds (none of the footprint rows complete):
    // 15 colonists and 15 beds (10 shipped houses + 5 built here), and 27
    // operational buildings (22 shipped + 5 houses).
    await expect(panel).toContainText("15/20");
    await expect(panel).toContainText("27/30");
    // no advance action exists past the last set
    await expect(page.locator("button[data-action='advance-age']")).toHaveCount(0);
  });
});
