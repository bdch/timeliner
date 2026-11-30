import { expect, test } from "@bdch/tamework";

test("renders every goal on the timeline", async ({ ui, page }) => {
  await ui.open("/?state=goals");

  await expect(page.locator(".ote-span")).toHaveCount(4);
  await expect(page.locator(".ote-span-card .ote-card-title")).toHaveText([
    "Beispielziel - Studium",
    "Beispielziel - Punkt",
    "Beispielziel - Nebenjob",
    "Beispielziel - Auswandern",
  ]);
  await expect(page.locator(".ote-plan-marker")).toHaveCount(1);

  await ui.assertScreenshot("goals-timeline");
});

test("keeps the plan marker for a point goal", async ({ ui, page }) => {
  await ui.open("/?state=point");

  await expect(page.locator(".ote-span.is-point")).toHaveCount(1);
  await expect(page.locator(".ote-plan-marker")).toHaveCount(1);

  await ui.assertScreenshot("point-goal");
});

test("shows the empty state", async ({ ui, page }) => {
  await ui.open("/?state=empty");

  await ui
    .findElementByCss(".ote-span-empty")
    .expectText("No goals on the timeline yet.");
  await expect(page.locator(".ote-span")).toHaveCount(0);
});
