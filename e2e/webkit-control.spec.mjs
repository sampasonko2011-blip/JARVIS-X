import { test, expect } from "@playwright/test";

test("WebKit control: a standalone page accepts a real button click", async ({ page, browserName }) => {
  test.skip(browserName !== "webkit", "WebKit control only");
  await page.setContent('<button id="b" onclick="this.dataset.clicked = \'yes\'">ok</button>');
  await page.locator("#b").click({ timeout: 5000 });
  await expect(page.locator("#b")).toHaveAttribute("data-clicked", "yes");
});
