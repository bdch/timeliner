import { expect, test } from "@bdch/tamework";

test("renders every goal on the timeline", async ({ ui, page }) => {
  await ui.open("/?state=goals");

  await expect(page.locator(".ote-span")).toHaveCount(4);
  await expect(page.locator(".ote-conflict-marker")).toHaveCount(1);
  await expect(page.locator(".ote-span.is-conflict")).toHaveCount(1);
  await expect(page.locator(".ote-span-card .ote-card-title")).toHaveText([
    "Example goal - Studies",
    "Example goal - Point",
    "Example goal - Side job",
    "Example goal - Emigrate",
  ]);
  await expect(page.locator(".ote-plan-marker")).toHaveCount(1);
  await expect(
    page.locator(".ote-span-card", { hasText: "Example goal - Point" }),
  ).toContainText("-39 days");

  await ui.assertScreenshot("goals-timeline");
});

test("keeps the plan marker for a point goal", async ({ ui, page }) => {
  await ui.open("/?state=point");

  await expect(page.locator(".ote-span.is-point")).toHaveCount(1);
  await expect(page.locator(".ote-span.is-point.has-anchor svg")).toHaveCount(1);
  await expect(page.locator(".ote-plan-marker")).toHaveCount(1);

  await ui.assertScreenshot("point-goal");
});

test("keeps goal cards from overlapping", async ({ ui, page }) => {
  await ui.open("/?state=goals");

  const boxes = await page.locator(".ote-span-card").evaluateAll((cards) =>
    cards.map((card) => {
      const rect = card.getBoundingClientRect();
      return {
        left: rect.left,
        right: rect.right,
        top: rect.top,
        bottom: rect.bottom,
      };
    }),
  );

  for (let first = 0; first < boxes.length; first += 1) {
    for (let second = first + 1; second < boxes.length; second += 1) {
      const left = boxes[first]!;
      const right = boxes[second]!;
      const overlaps =
        left.left < right.right &&
        right.left < left.right &&
        left.top < right.bottom &&
        right.top < left.bottom;

      expect(overlaps, `cards ${first} and ${second} overlap`).toBe(false);
    }
  }
});

test("shows the empty state", async ({ ui, page }) => {
  await ui.open("/?state=empty");

  await ui
    .findElementByCss(".ote-span-empty")
    .expectText("No goals on the timeline yet.");
  await expect(page.locator(".ote-span")).toHaveCount(0);
});
