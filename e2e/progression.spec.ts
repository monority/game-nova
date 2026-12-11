import { expect, test } from "@playwright/test";
import { pause } from "./helpers.js";

/**
 * Age progression through the real UI, from the shipped village start.
 *
 * Step167 P4 re-pinned the Age-1 door: it asks for the age's own village —
 * twenty colonists AND a satisfaction band (70 %) held for thirty ticks — and
 * the Age-2 door asks fifty colonists at 85 % held sixty. Both are scenario
 * facts here: the journey's subject is the PANEL and the BUTTON, not the
 * governor. Every gate is read from the injected state by the production
 * predicates, and every transition goes through `advance-age`.
 *
 * The injection needs no tick: a command repaints the cockpit from the live
 * state, so a paused simulation reads what the fixture wrote instead of
 * recomputing it.
 */
test.describe("NOVA progression", () => {
  test("age progression loop: Age 1 → 2 → 3 through the progression panel", async ({ page }) => {
    await page.goto("/");
    await pause(page);

    const panel = page.locator("#progression");
    const objective = page.locator("#objective");

    // --- Age 1: the village gate, one milestone still open on a bare board ---
    await page.evaluate(() => {
      const s = window.__nova!.getState();
      s.population = 20;
      s.satisfaction = 100;
      s.satisfactionPalierTicks = 30;
      s.resources.money = 1500;
      // Step169 : l'âge de pierre paie ses découvertes en bois, et le kit n'en
      // ships plus — le fixture finance donc la recherche qu'il mesure.
      s.resources.wood = 100;
    });
    // Step179 : la recherche a son onglet, et la liste dit ce que la techno
    // apporte. Acheter reste un repaint qui ne tick pas.
    await page.locator("button[data-tab='techs']").click();
    await expect(panel).toContainText("Technologies de cet âge");
    await expect(panel).toContainText("+1 nourriture par ferme");
    await expect(panel).toContainText("+1 pierre par carrière");
    await page.locator("button[data-action='research-cropRotation']").click();
    expect(await page.evaluate(() => window.__nova!.getState().researchedTechs.length)).toBe(1);

    // back to the age tab: the milestones and the door live there
    await page.locator("button[data-tab='age']").click();
    await expect(panel).toContainText("Âge de la Fondation (âge 1)");
    await expect(panel).toContainText("20 habitants");
    await expect(panel).toContainText("Satisfaction 70 % tenue 30 ticks");
    // Step179 L5: the door counts one technology, and the click above paid it.
    await expect(panel).toContainText("1 technologie");
    // every row reads as met, which is what opens the door
    await expect(panel.getByText("✓", { exact: true })).toHaveCount(3);
    // the old four doors are gone: no building count, no granary
    await expect(panel).not.toContainText("24 bâtiments opérationnels");
    await expect(panel).not.toContainText("Nourriture 100");

    // --- advance to Age 2 via the panel button (UI) ---
    // Step158 lot C: the open door carries the age's bilan, and the banner is
    // clamp(220px, …, 340px): the bilan must wrap inside it.
    await expect(objective).toContainText("Porte ouverte — passe à l'âge 2.");
    await expect(objective).toContainText("Bilan de l'âge 1");
    const overflow = await objective.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(overflow, "the bilan overflows the banner horizontally").toBeLessThanOrEqual(0);
    const advance1 = page.locator("button[data-action='advance-age']");
    await expect(advance1).toBeVisible();
    await advance1.click();

    // The bilan belongs to the age that just ended: the new age's door is shut.
    await expect(objective).not.toContainText("Bilan de l'âge 1");
    expect(await page.evaluate(() => window.__nova!.getState().age)).toBe(2);
    await expect(panel).toContainText("Âge de l'Expansion (âge 2)");
    await expect(panel).not.toContainText("marché opérationnel");
    await expect(panel).toContainText("50 habitants");
    await expect(page.locator("button[data-action='advance-age']")).toHaveCount(0);

    // --- Age 2: the prosperity band, held longer ---
    await page.evaluate(() => {
      const s = window.__nova!.getState();
      s.population = 50;
      s.satisfaction = 100;
      s.satisfactionPalierTicks = 60;
      s.resources.money = 1500;
    });
    await page.locator("button[data-tab='techs']").click();
    // Age 2's own discoveries are offered; Age 1's unread one is folded away.
    await expect(panel).toContainText("Âges précédents (1)");
    await expect(panel).toContainText("Routes commerciales");
    // 2026-12-11 : les prérequis se lisent sous l'effet. Rotation des cultures
    // a été achetée à l'âge 1, donc Irrigation est ouverte ; Maçonnerie ne
    // l'est pas, donc Mines profondes annonce ce qui lui manque.
    await expect(panel).toContainText("Requiert : Maçonnerie");
    await expect(panel).not.toContainText("Requiert : Rotation des cultures");
    await page.locator("button[data-action='research-irrigation']").click();
    await page.locator("button[data-tab='age']").click();
    await expect(panel).toContainText("50 habitants");
    await expect(panel).toContainText("Satisfaction 85 % tenue 60 ticks");
    // Step179 L5: the Age-2 door asks two technologies; the carriage brings the
    // second one (the first was bought in Age 1).
    await expect(panel).toContainText("2 technologies");
    await expect(panel.getByText("✓", { exact: true })).toHaveCount(3);

    // --- advance to Age 3 via the panel button (UI) ---
    const advance2 = page.locator("button[data-action='advance-age']");
    await expect(advance2).toBeVisible();
    await advance2.click();
    expect(await page.evaluate(() => window.__nova!.getState().age)).toBe(3);

    // --- Age 3 renders: name and the phenotype's four rows ---
    await expect(panel).toContainText("Âge de la Prospérité (âge 3)");
    await expect(panel).toContainText("20 couchages");
    await expect(panel).toContainText("30 bâtiments opérationnels");
    await expect(panel).toContainText("Population 20");
    await expect(panel).toContainText("Nourriture 75");
    // the village owns no beds and no thirty buildings: the rows stay open
    await expect(panel).toContainText("0/20");
    await expect(page.locator("button[data-action='advance-age']")).toHaveCount(0);
  });
});
