import { expect, test } from "@bdch/tamework";

test("renders the activity view", async ({ ui, page }) => {
  await ui.open("/?state=activity");

  await expect(page.locator(".ote-row")).toHaveCount(4);
  await expect(page.locator(".ote-row-anchor")).toHaveCount(4);
  await expect(page.locator(".ote-row-anchor svg")).toHaveCount(4);
  await expect(page.locator(".ote-heat-cell:not(.ote-heat-0)")).not.toHaveCount(0);
  await expect(page.locator(".ote-bar-row")).toHaveCount(4);

  await ui.assertScreenshot("activity-view");
});
