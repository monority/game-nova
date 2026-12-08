import { expect, test } from "@playwright/test";
import { pause } from "./helpers.js";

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
    // the four extra houses, two farms (Step166: growth needs a harvest that
    // feeds the newcomer), funds the granary, and the research loop is the two
    // Age-1 discoveries.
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
      // Step166: admission pays for the newcomer from the HARVEST, so the
      // scenario has to give the colony the production it asks of it. The
      // opening's five huts bring 10 (plus the Center's 1) for fourteen
      // mouths; two farms (3 each, a free Age-1 road, one hand each) take the
      // harvest to 17 — enough for the fifteenth, and their hands are the four
      // the colony had idle.
      let farms = 0;
      for (let y = 0; y < s.world.height && farms < 2; y++) {
        for (let x = 0; x < s.world.width && farms < 2; x++) {
          if (!free(x, y)) continue;
          const around: Array<[number, number]> = [
            [x + 1, y],
            [x - 1, y],
            [x, y + 1],
            [x, y - 1],
          ];
          const road = around.find(([rx, ry]) => free(rx, ry));
          if (!road) continue;
          if (!h.command({ kind: "placeRoads", cells: [key(road[0], road[1])] }).ok) continue;
          if (h.command({ kind: "placeBuilding", type: "farm", x, y }).ok) farms++;
        }
      }
      return { ok: homes === 4 && farms === 2, homes, farms };
    });
    expect(built.ok).toBe(true);

    // Construction is two ticks: the buildings row counts OPERATIONAL
    // buildings, so the door is still shut until they land. Step at 1x with a
    // tick budget instead of a wall-clock wait at 8x (measured: the burst ran
    // to tick 54-92 depending on the load). The hand-grown colony eats faster
    // than its five farms produce, so a long burst ate the granary — and, past
    // zero, the population — below the gate before the run could read it.
    const beforeBuild = await page.evaluate(() => window.__nova!.getState().tick);
    await page.getByRole("button", { name: "1x", exact: true }).click();
    await page.waitForFunction((tick) => window.__nova!.getState().tick >= tick + 3, beforeBuild, {
      timeout: 10_000,
    });
    await pause(page);

    // Re-state the fixture with the clock stopped: the population, the granary
    // and (Step166) the harvest are scenario facts here — fourteen mouths,
    // fourteen beds, seventeen food/tick. Then run exactly one tick so the
    // panels repaint;
    // the gate is untouched — it still needs food >= 100 and 14 colonists.
    const pausedAt = await page.evaluate(() => window.__nova!.getState().tick);
    await page.evaluate(() => {
      const s = window.__nova!.getState();
      s.resources.food = 180;
      s.population = 14;
    });
    await page.getByRole("button", { name: "1x", exact: true }).click();
    await page.waitForFunction((tick) => window.__nova!.getState().tick > tick, pausedAt, {
      timeout: 10_000,
    });
    await pause(page);

    // --- Age 1: panel shows the age's village gate; advance hidden until the
    // two technologies are researched ---
    await expect(page.locator("#progression")).toContainText("Âge de la Fondation (âge 1)");
    await expect(page.locator("#progression")).toContainText("Population 14");
    await expect(page.locator("#progression")).toContainText("24 bâtiments opérationnels");
    await expect(page.locator("#progression")).toContainText("Nourriture 100");
    await expect(page.locator("#progression")).toContainText("2 technologies recherchées");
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
    await expect(page.locator("#progression")).toContainText("Âge de l'Expansion (âge 2)");
    // Age-2 set renders (four Step021 dimensions, no market since Step065)
    await expect(page.locator("#progression")).toContainText("5 technologies recherchées");
    await expect(page.locator("#progression")).not.toContainText("marché opérationnel");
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
    // Admission is one colonist per tick once the bed lands, so the growth is
    // bounded by construction + one admission — three ticks. The wait still
    // carries an explicit budget (Step164): an open-ended wait on this
    // deficit colony drained the granary under the Age-2 gate (measured 54/60
    // at the failure) and the advance button this step is about never appeared.
    const beforeGrow = await page.evaluate(() => window.__nova!.getState().tick);
    await page.getByRole("button", { name: "1x", exact: true }).click();
    await page.waitForFunction(
      (tick) => {
        const s = window.__nova!.getState();
        return s.tick >= tick + 4 && s.population >= 15;
      },
      beforeGrow,
      { timeout: 10_000 },
    );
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
    await expect(panel).toContainText("Âge de la Prospérité (âge 3)");
    await expect(panel).toContainText("Population 20");
    await expect(panel).toContainText("Nourriture 75");
    await expect(panel).toContainText("30 bâtiments opérationnels");
    // Step104: the row reads housing SLOTS, not houses — ten level-1 houses
    // are ten beds, so the panel says "20 couchages" and the value below is 10.
    await expect(panel).toContainText("20 couchages");
    // current values against thresholds (none of the footprint rows complete):
    // 15 colonists and 15 beds (10 shipped houses + 5 built here), and 29
    // operational buildings (22 shipped + 5 houses + the two farms Step166
    // needs to feed the fifteenth mouth).
    await expect(panel).toContainText("15/20");
    await expect(panel).toContainText("29/30");
    // no advance action exists past the last set
    await expect(page.locator("button[data-action='advance-age']")).toHaveCount(0);
  });
});
