import { expect, test } from "@playwright/test";
import { pause, waitForTick } from "./helpers.js";

test.describe("NOVA interaction flows", () => {
  test("placement: guidance, paid cost, refusal keeps the selection", async ({ page }) => {
    await page.goto("/?view=full"); // this test drives the cockpit surface
    await pause(page);

    // Age 1 pays in TIMBER (owner, 2026-12-04): the quarry is 8 wood, never
    // planks (the workshop that saws them is Age 2) and never money (there is
    // no treasury before Age 2). Injecting the wood proves the gate opens
    // through the palette and that the deduction is atomic.
    await page.evaluate(() => {
      window.__nova!.getState().resources.wood = 30;
    });
    const money = await page.evaluate(() => window.__nova!.getState().resources.money);
    await page.locator("button[data-build-type='quarry']").click();
    await page.locator("#app canvas").click({ position: { x: 600, y: 160 } });
    const quarry = await page.evaluate(() => {
      const s = window.__nova!.getState();
      return {
        count: Object.values(s.buildings).filter((b) => b.type === "quarry").length,
        wood: s.resources.wood,
        planks: s.resources.planks,
        money: s.resources.money,
      };
    });
    expect(quarry.count).toBe(1);
    expect(quarry.wood).toBe(22); // 30 seeded − 8 for the quarry
    expect(quarry.planks).toBe(0); // a quarry is felled timber, not sawn timber
    expect(quarry.money).toBe(money); // placement never bills money (D3)

    // selecting announces the guidance; a successful placement confirms and deselects
    const farm = page.locator("button[data-build-type='farm']");
    await farm.click();
    await expect(page.locator(".nova-status")).toHaveText("Placement : Ferme — clique une case libre");
    const stock = () =>
      page.evaluate(() => ({
        money: window.__nova!.getState().resources.money,
        wood: window.__nova!.getState().resources.wood,
        planks: window.__nova!.getState().resources.planks,
      }));
    const before = await stock();
    await page.locator("#app canvas").click({ position: { x: 680, y: 160 } });
    await expect(page.locator(".nova-status")).toHaveText("Posé : Ferme.");
    await expect(farm).not.toHaveAttribute("data-selected", "true");
    const placed = await stock();
    expect(placed.wood).toBe(before.wood - 3); // three timber per farm
    expect(placed.planks).toBe(before.planks);
    expect(placed.money).toBe(before.money);

    // an invalid cell states the reason and keeps the selection armed
    await farm.click();
    await page.locator("#app canvas").click({ position: { x: 680, y: 160 } });
    await expect(page.locator(".nova-status")).toContainText("Placement impossible — cette case est déjà prise.");
    await expect(farm).toHaveAttribute("data-selected", "true");

    // Before any click, the cursor states the price and — on this occupied
    // cell — the reason: hovering is enough to learn both (Step164).
    await page.locator("#app canvas").hover({ position: { x: 680, y: 160 } });
    const tooltip = page.locator(".nova-tooltip");
    await expect(tooltip).toBeVisible();
    await expect(tooltip).toHaveText("Ferme · 3 bois — cette case est déjà prise");
    await page.locator("#app canvas").hover({ position: { x: 760, y: 160 } });
    await expect(tooltip).toHaveText("Ferme · 3 bois");
  });

  test("inspect → remove restores the cell and the stats; mothball → reactivate balances", async ({
    page,
  }) => {
    await page.goto("/?view=full"); // this test drives the cockpit surface
    await pause(page);
    // Age 1 has no books to read: maintenance only exists from Age 2, so the
    // "stats" this journey follows are the colony's LABOUR. A farm is a post,
    // and a post counts only while it works — that is what removal and
    // mothball take away and give back. Re-pinned 2026-12-04 (Step153): the old
    // observable was maintenancePerTick, always 0 in a moneyless age.
    await page.evaluate(() => {
      const s = window.__nova!.getState();
      s.resources.wood = 40; // four farms' worth; the ticks stay paused
      s.resources.food = 180; // the farm's output must not be confounded by famine
      s.resources.water = 80; // one well is about to be removed...
      // ...to free one hand. The day-0 colony employs exactly one colonist per
      // post, so a new post would otherwise stay idle — and an idle farm is not
      // the thing this journey measures. Its water is buffered above for the
      // few ticks this test runs (same device as the W1 journey below).
      const well = Object.values(s.buildings).find((b) => b.type === "well");
      if (well) window.__nova!.command({ kind: "removeBuilding", id: well.id });
    });
    const base = await page.evaluate(() => ({
      working: window.__nova!.stats().workingFarms,
      wood: window.__nova!.getState().resources.wood,
    }));
    const farms = () =>
      page.evaluate(
        () =>
          Object.values(window.__nova!.getState().buildings).filter((b) => b.type === "farm")
            .length,
      );
    const working = () => page.evaluate(() => window.__nova!.stats().workingFarms);
    // Staffing requires road access, and the click position is not a promised
    // road cell: lay a real road on a free neighbour of the farm, the same law
    // the campaign follows.
    const connectFarm = () =>
      page.evaluate(() => {
        const s = window.__nova!.getState();
        const farm = Object.values(s.buildings).find((b) => b.type === "farm");
        if (!farm) throw new Error("farm missing");
        const roads = Object.values(s.roads).flatMap((r) => r.cells);
        const free = [
          { x: farm.x + 1, y: farm.y },
          { x: farm.x - 1, y: farm.y },
          { x: farm.x, y: farm.y + 1 },
          { x: farm.x, y: farm.y - 1 },
        ].find((c) => {
          const key = `${c.x},${c.y}`;
          if (c.x < 0 || c.y < 0 || c.x >= s.world.width || c.y >= s.world.height) return false;
          if (roads.includes(key) || s.world.blockedCells[key]) return false;
          return !Object.values(s.buildings).some((b) => b.x === c.x && b.y === c.y);
        });
        if (!free) throw new Error("no free neighbour for a road");
        const result = window.__nova!.command({
          kind: "placeRoads",
          cells: [`${free.x},${free.y}`],
        });
        if (!result.ok) throw new Error("road refused: " + result.reason);
      });

    // place and mature a farm so it really works a hand
    await page.locator("button[data-build-type='farm']").click();
    await page.locator("#app canvas").click({ position: { x: 600, y: 160 } });
    const farmsBefore = await farms();
    await connectFarm();
    await page.getByRole("button", { name: "8x", exact: true }).click();
    await expect.poll(working, { timeout: 15_000 }).toBe(base.working + 1);
    await pause(page);

    // the palette auto-deselected, so this click inspects the building
    await page.locator("#app canvas").click({ position: { x: 600, y: 160 } });
    const remove = page.locator("button[data-action='remove-building']");
    await expect(remove).toBeVisible();
    // the inspection states the farm's staffing rank and state. (The old
    // pattern only accepted the "no road access" branch: the staffed form reads
    // "affectation 1/10 · avec ouvrier", without the dot it was written with.)
    await expect(page.locator("#inspection")).toContainText(
      /affectation (\d+\/\d+ · (avec ouvrier|sans ouvrier)|· sans accès routier)/,
    );
    const spent = await page.evaluate(() => ({
      money: window.__nova!.getState().resources.money,
      wood: window.__nova!.getState().resources.wood,
    }));
    await remove.click();
    const removed = await page.evaluate(() => ({
      money: window.__nova!.getState().resources.money,
      wood: window.__nova!.getState().resources.wood,
      working: window.__nova!.stats().workingFarms,
    }));
    expect(await farms()).toBe(farmsBefore - 1);
    expect(removed.money).toBe(spent.money); // no refund
    expect(removed.wood).toBe(spent.wood); // the timber is gone for good
    expect(removed.working).toBe(base.working); // relief at the next calculation

    // the cell is reusable: same spot, same price
    await page.locator("button[data-build-type='farm']").click();
    await page.locator("#app canvas").click({ position: { x: 600, y: 160 } });
    const again = await page.evaluate(() => ({
      money: window.__nova!.getState().resources.money,
      wood: window.__nova!.getState().resources.wood,
    }));
    expect(await farms()).toBe(farmsBefore);
    expect(again.money).toBe(spent.money); // same spot, same price: three wood
    expect(again.wood).toBe(spent.wood - 3);

    // mothball the matured farm: the hand is freed; reactivate restores the post
    await connectFarm();
    await page.getByRole("button", { name: "8x", exact: true }).click();
    await expect.poll(working, { timeout: 15_000 }).toBe(base.working + 1);
    await pause(page);
    await page.locator("#app canvas").click({ position: { x: 600, y: 160 } });
    const mothball = page.locator("button[data-action='deactivate-building']");
    await expect(mothball).toBeVisible();
    await mothball.click();
    const off = await page.evaluate(() => ({
      working: window.__nova!.stats().workingFarms,
      active: Object.values(window.__nova!.getState().buildings).filter(
        (b) => b.type === "farm" && b.active,
      ).length,
    }));
    expect(off.working).toBe(base.working); // relief at the next calculation
    expect(off.active).toBe(farmsBefore - 1);

    await expect(page.locator("button[data-action='reactivate-building']")).toBeVisible();
    await page.locator("button[data-action='reactivate-building']").click();
    // Reactivation clears the mothball flag at once; the HAND comes back from
    // the staffing pass, which only a tick runs. A paused colony would sit at
    // zero for ever, so the last reading is taken after two ticks at 1x.
    expect(
      await page.evaluate(
        () =>
          Object.values(window.__nova!.getState().buildings).filter(
            (b) => b.type === "farm" && b.active,
          ).length,
      ),
    ).toBe(farmsBefore);
    const tickBefore = await page.evaluate(() => window.__nova!.getState().tick);
    await page.getByRole("button", { name: "1x", exact: true }).click();
    await expect
      .poll(() => page.evaluate(() => window.__nova!.getState().tick), { timeout: 15_000 })
      .toBeGreaterThanOrEqual(tickBefore + 2);
    await pause(page);
    expect(await working()).toBe(base.working + 1);
  });

  test("overlays: every mode drives the scene, drill-down names the contributors", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(String(error)));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });

    await page.goto("/?view=full"); // this test drives the cockpit surface
    await pause(page);
    const before = await page.evaluate(() => JSON.stringify(window.__nova!.getState()));

    // Step179 L6: the nine toggles live behind one menu button.
    await page.locator("button[data-action='overlay-menu']").click();

    // each click rebuilds the tinted meshes, so a renderer error surfaces here
    for (const mode of [
      "staffing",
      "causes",
      "deposits",
      "food",
      "water",
      "pollution",
      "population",
      "logistics",
      "none",
    ]) {
      const button = page.locator(`button[data-action='overlay-${mode}']`);
      await button.click();
      await expect(button).toHaveAttribute("data-active", "true");
      expect(await page.evaluate(() => window.__nova!.overlay())).toBe(mode);
    }
    // the last click landed on "none", which clears the sibling markers
    await expect(page.locator("button[data-action='overlay-food']")).not.toHaveAttribute(
      "data-active",
      "true",
    );
    // overlays are a view: they mutate no simulation state
    expect(await page.evaluate(() => JSON.stringify(window.__nova!.getState()))).toBe(before);

    // Step167: the shipped board boots empty, so the drill-down has nothing to
    // name. Place the Center and one well + one farm around its square (the
    // Center IS the first access network, Step167-bis), let them mature, and the
    // panel has producers to describe.
    await page.evaluate(() => {
      const h = window.__nova!;
      const s = h.getState();
      // Step169 : le kit ne ships plus de bois — le fixture finance les deux
      // postes qu'il veut voir décrits dans le panneau.
      s.resources.wood = 100;
      const key = (x: number, y: number) => `${x},${y}`;
      const free = (x: number, y: number) => {
        if (x < 0 || y < 0 || x >= s.world.width || y >= s.world.height) return false;
        const k = key(x, y);
        if (s.world.blockedCells[k] || s.woodDeposits[k] || s.stoneDeposits[k]) return false;
        if (s.foodDeposits[k]) return false;
        if (Object.values(s.buildings).some((b) => b.x === x && b.y === y)) return false;
        return true;
      };
      let center: { x: number; y: number } | null = null;
      for (let y = 0; y < s.world.height && !center; y++) {
        for (let x = 0; x < s.world.width && !center; x++) {
          if (free(x, y) && h.command({ kind: "placeBuilding", type: "colonyCenter", x, y }).ok) {
            center = { x, y };
          }
        }
      }
      if (!center) return;
      for (const type of ["well", "farm"] as const) {
        for (const [dx, dy] of [
          [1, 1],
          [-1, 1],
          [1, -1],
          [-1, -1],
          [2, 1],
          [2, 0],
        ] as const) {
          if (h.command({ kind: "placeBuilding", type, x: center.x + dx, y: center.y + dy }).ok) break;
        }
      }
    });
    await page.getByRole("button", { name: "1x", exact: true }).click();
    await expect
      .poll(async () => page.evaluate(() => window.__nova!.getState().tick), { timeout: 10_000 })
      .toBeGreaterThan(3);
    await pause(page);

    // drill-down: the forecast rows are the entry point, the panel names producers
    for (const [resource, label] of [
      ["food", "Nourriture — contributeurs"],
      ["water", "Eau — contributeurs"],
    ] as const) {
      await page.locator(`#stats [data-resource='${resource}']`).click();
      const panel = page.locator("#inspection");
      await expect(panel).toBeVisible();
      await expect(panel).toContainText(label);
      await expect(panel).toContainText("Consommation :");
      await expect(panel).toContainText(/avec ouvrier|sans ouvrier|au repos/);
    }
    await expect(page.locator("#inspection")).toContainText("Puits");

    // Step053 F1: the admission gate names its threshold when air is foul and
    // housing has headroom. D2 ships pop 10 in 10 residences, so three extra
    // homes give the alert room to persist while air quality collapses.
    const placed = await page.evaluate(() => {
      const h = window.__nova!;
      const s = h.getState();
      const roads = Object.values(s.roads).flatMap((r) => r.cells);
      let homes = 0;
      for (let y = 0; y < s.world.height && homes < 3; y++) {
        for (let x = 0; x < s.world.width && homes < 3; x++) {
          const k = `${x},${y}`;
          if (s.world.blockedCells[k] || s.woodDeposits[k] || s.stoneDeposits[k]) continue;
          if (roads.includes(k)) continue;
          if (Object.values(s.buildings).some((b) => b.x === x && b.y === y)) continue;
          if (h.command({ kind: "placeBuilding", type: "residence", x, y }).ok) homes++;
        }
      }
      s.pollution = 90; // quality 10 → below the 25 admission threshold
      s.resources.food = 30;
      // The stone-age opening owns no emitter (the workshop is Age 2) and ships
      // a park that absorbs 2/tick, so injected pollution would decay under the
      // threshold before the alert is read. Hold the air foul for the ticks this
      // assertion needs: the same kind of scenario injection as the value above.
      window.setInterval(() => {
        window.__nova!.getState().pollution = 90;
      }, 100);
      return homes;
    });
    expect(placed).toBe(3);
    await page.getByRole("button", { name: "8x", exact: true }).click();
    await expect(page.locator("#stats .nova-alerts")).toContainText("Croissance bloquée");
    await expect(page.locator("#stats .nova-alerts")).toContainText("seuil d'admission 25");
    await pause(page);
    expect(errors).toEqual([]);
  });

  test("keyboard: Space toggles pause, digits set speed", async ({ page }) => {
    await page.goto("/");
    await waitForTick(page, 2); // running at 1x

    // Space → pause: the tick freezes
    await page.keyboard.press("Space");
    const pausedTick = await page.evaluate(() => window.__nova!.getState().tick);
    await page.waitForTimeout(1200);
    expect(await page.evaluate(() => window.__nova!.getState().tick)).toBe(pausedTick);

    // Space again → resume at last speed
    await page.keyboard.press("Space");
    await waitForTick(page, pausedTick + 2);

    // digit 8 → 8x: many ticks in a short window (≈12 at 8 tps, ≈1 at 1x)
    await page.keyboard.press("8");
    const before8 = await page.evaluate(() => window.__nova!.getState().tick);
    await page.waitForTimeout(1500);
    await pause(page);
    const after8 = await page.evaluate(() => window.__nova!.getState().tick);
    expect(after8 - before8).toBeGreaterThan(6);
  });

  test("save/load round-trip, overlay coherence, and preference persistence", async ({ page }) => {
    await page.goto("/?view=full"); // this test drives the cockpit surface
    await pause(page);
    // Age 1 pays in timber: a residence and a farm are 3 wood each, and money
    // is not billed (there is none before Age 2).
    await page.evaluate(() => {
      window.__nova!.getState().resources.wood = 30;
    });

    // a player change, saved, then reverted by a second placement
    await page.locator("button[data-build-type='residence']").click();
    await page.locator("#app canvas").click({ position: { x: 600, y: 160 } });
    await page.locator("button[data-action='save']").click();
    await expect(page.locator(".nova-status")).toHaveText("Colonie sauvegardée.");
    const saved = await page.evaluate(() => {
      const s = window.__nova!.getState();
      return {
        money: s.resources.money,
        wood: s.resources.wood,
        residences: Object.values(s.buildings).filter((b) => b.type === "residence").length,
      };
    });
    await page.locator("button[data-build-type='farm']").click();
    await page.locator("#app canvas").click({ position: { x: 680, y: 160 } });
    const afterPlacement = await page.evaluate(() => {
      const s = window.__nova!.getState();
      return { money: s.resources.money, wood: s.resources.wood };
    });
    expect(afterPlacement.money).toBe(saved.money); // D3: no money cost
    expect(afterPlacement.wood).toBe(saved.wood - 3); // three timber for the farm

    await page.locator("button[data-action='load']").click();
    await expect(page.locator(".nova-status")).toHaveText("Colonie chargée.");
    expect(
      await page.evaluate(() => {
        const s = window.__nova!.getState();
        return {
          money: s.resources.money,
          wood: s.resources.wood,
          residences: Object.values(s.buildings).filter((b) => b.type === "residence").length,
        };
      }),
    ).toEqual(saved);

    // Step039: the UI keeps its overlay across a load while a fresh renderer
    // boots with "none" — the scene must not diverge from the marker
    await page.locator("button[data-action='overlay-menu']").click();
    await page.locator("button[data-action='overlay-staffing']").click();
    await page.locator("button[data-action='save']").click();
    await page.locator("button[data-action='load']").click();
    await expect(page.locator(".nova-status")).toHaveText("Colonie chargée.");
    await expect(page.locator("button[data-action='overlay-staffing']")).toHaveAttribute(
      "data-active",
      "true",
    );
    expect(await page.evaluate(() => window.__nova!.overlay())).toBe("staffing");
    await page.locator("button[data-action='overlay-none']").click();
    expect(await page.evaluate(() => window.__nova!.overlay())).toBe("none");

    // preferences survive a reload, and a corrupt payload falls back to defaults
    await page.locator("button[data-action='speed-4x']").click();
    await page.locator("button[data-action='overlay-food']").click();
    await page.reload();
    await expect(page.locator("button[data-action='speed-4x']")).toHaveAttribute(
      "data-active",
      "true",
    );
    await expect(page.locator("button[data-action='overlay-food']")).toHaveAttribute(
      "data-active",
      "true",
    );
    expect(await page.evaluate(() => window.__nova!.overlay())).toBe("food");

    await page.evaluate(() => localStorage.setItem("nova-prefs", "not-json{"));
    await page.reload();
    for (const action of ["speed-4x", "overlay-food"]) {
      await expect(page.locator(`button[data-action='${action}']`)).not.toHaveAttribute(
        "data-active",
        "true",
      );
    }
    expect(await page.evaluate(() => window.__nova!.overlay())).toBe("none");
  });
});

test.describe("W1 inactivity reason in the inspector", () => {
  test("names the cause, and follows it when the cause changes", async ({ page }) => {
    await page.goto("/?view=full"); // this test drives the cockpit surface
    await pause(page);

    // Make the cause under test unambiguous: ONE tail post (the workshop we
    // build) and ONE spare worker. The day-0 colony employs exactly one colonist
    // per vital post, so free a seat by removing one well (its water is buffered
    // for the few ticks this test runs). The status line is what is being
    // measured, not survival.
    await page.evaluate(() => {
      const state = window.__nova!.getState();
      // The workshop is an Age-2 building (owner, 2026-12-04): the scenario
      // opens Age 2 and funds its masonry. The timber is exactly its own price
      // (6), so placement succeeds and NOTHING is left to saw — the input
      // shortage is the reason line this journey reads.
      state.age = 2;
      state.resources.stone = 20;
      state.resources.wood = 6;
      // Age 2 lays priced roads (5 money a cell), and this journey lays one.
      state.resources.money = 100;
      state.resources.food = 180;
      state.resources.water = 80;
      let freed = false;
      for (const b of Object.values(state.buildings)) {
        if (b.type === "workshop") window.__nova!.command({ kind: "removeBuilding", id: b.id });
        if (!freed && b.type === "well") {
          window.__nova!.command({ kind: "removeBuilding", id: b.id });
          freed = true;
        }
      }
    });

    // The palette paints from the state: an age written into the state is not on
    // screen until a tick redraws it, and a button the UI still holds locked at
    // Age 1 would swallow the click. One 1x tick, then back to paused.
    const tickBeforeAge = await page.evaluate(() => window.__nova!.getState().tick);
    await page.getByRole("button", { name: "1x", exact: true }).click();
    await waitForTick(page, tickBeforeAge + 1);
    await pause(page);

    // Place a workshop through the real palette, then inspect the same cell.
    await page.locator("button[data-build-type='workshop']").click();
    await page.locator("#app canvas").click({ position: { x: 600, y: 160 } });
    await page.locator("#app canvas").click({ position: { x: 600, y: 160 } });

    const activity = page.locator("#inspection [data-activity]");
    await expect(activity).toHaveText("En construction");

    // Give it road access: staffing requires it, and the click position is not a
    // promised road cell. A real road command on a free neighbour of the new
    // workshop — the same law the campaign follows.
    await page.evaluate(() => {
      const state = window.__nova!.getState();
      const shop = Object.values(state.buildings).find(
        (b) => b.type === "workshop" && b.status === "underConstruction",
      );
      if (!shop) throw new Error("workshop missing");
      const cells: string[] = [];
      for (const road of Object.values(state.roads)) cells.push(...road.cells);
      const neighbours = [
        { x: shop.x + 1, y: shop.y },
        { x: shop.x - 1, y: shop.y },
        { x: shop.x, y: shop.y + 1 },
        { x: shop.x, y: shop.y - 1 },
      ];
      const free = neighbours.find((c) => {
        const key = `${c.x},${c.y}`;
        if (c.x < 0 || c.y < 0 || c.x >= state.world.width || c.y >= state.world.height) return false;
        if (cells.includes(key)) return false;
        return !Object.values(state.buildings).some((b) => b.x === c.x && b.y === c.y);
      });
      if (!free) throw new Error("no free neighbour for a road");
      const result = window.__nova!.command({ kind: "placeRoads", cells: [`${free.x},${free.y}`] });
      if (!result.ok) throw new Error("road refused: " + result.reason);
    });

    // Finish the shell: under the official law a workshop with no wood is NOT
    // staffed — the status line is the very thing that has to explain it.
    await page.getByRole("button", { name: "8x", exact: true }).click();
    await expect
      .poll(
        () =>
          page.evaluate(() =>
            Object.values(window.__nova!.getState().buildings).some(
              (b) => b.type === "workshop" && b.status === "operational",
            ),
          ),
        { timeout: 15_000 },
      )
      .toBe(true);
    await pause(page);

    // No wood: the panel names the INPUT, not the workforce.
    await page.locator("#app canvas").click({ position: { x: 600, y: 160 } });
    await expect(activity).toHaveText("Matière première insuffisante");

    // The wood arrives: the same building is staffed, then transforms on the
    // following tick (assignment decides, the phase consumes). 1x so the stock
    // cannot be eaten before the panel is read.
    const tickBefore = await page.evaluate(() => window.__nova!.getState().tick);
    await page.evaluate(() => {
      // Enough for many batches: the panel is read after a few ticks, and a
      // stock that ran dry would (correctly) flip the reason back to input.
      window.__nova!.getState().resources.wood = 100;
    });
    await page.getByRole("button", { name: "1x", exact: true }).click();
    await waitForTick(page, tickBefore + 2);
    await pause(page);
    await page.locator("#app canvas").click({ position: { x: 600, y: 160 } });
    await expect(activity).toHaveText("Opérationnel");

    // Resting is a decision, not a shortage: the panel says so.
    await page.locator("button[data-action='deactivate-building']").click();
    await page.locator("#app canvas").click({ position: { x: 600, y: 160 } });
    await expect(activity).toHaveText("Bâtiment au repos");
  });
});
