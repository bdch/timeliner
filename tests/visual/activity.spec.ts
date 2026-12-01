import { expect, test } from "@bdch/tamework";

test("renders the activity view", async ({ ui, page }) => {
  await ui.open("/?state=activity");

  await expect(page.locator(".ote-activity-layout")).toHaveCount(1);
  await expect(page.locator(".ote-activity-sidebar .ote-heatmap")).toHaveCount(1);
  await expect(page.locator(".ote-activity-sidebar .ote-bars")).toHaveCount(1);
  await expect(page.locator(".ote-activity-sidebar select")).toHaveCount(1);
  await expect(page.locator(".ote-row")).toHaveCount(4);
  await expect(page.locator(".ote-group-month")).toHaveCount(1);
  expect(await page.locator(".ote-group-day").count()).toBeGreaterThanOrEqual(1);
  await expect(page.locator(".ote-row-anchor")).toHaveCount(4);
  await expect(page.locator(".ote-row-anchor svg")).toHaveCount(4);
  await expect(page.locator(".ote-heat-cell")).toHaveCount(70);
  await expect(page.locator(".ote-heat-cell:not(.ote-heat-0)")).not.toHaveCount(0);
  await expect(page.locator(".ote-bar-row")).toHaveCount(5);
  await expect(page.locator(".ote-bar-fill")).toHaveCount(5);
  await expect(page.locator(".ote-segmented")).toHaveCount(1);
  await expect(page.locator(".ote-segment")).toHaveCount(4);
  await expect(page.locator(".ote-segment.is-active")).toHaveCount(1);
  await expect(page.locator(".ote-chip.is-active")).toHaveCount(1);

  await ui.assertScreenshot("activity-view");
});
