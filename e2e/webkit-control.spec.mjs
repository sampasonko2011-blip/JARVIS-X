import { test, expect } from "@playwright/test";

test("WebKit control: a standalone page accepts a real button click", async ({ page, browserName }) => {
  test.skip(browserName !== "webkit", "WebKit control only");
  await page.setContent('<button id="b">ok</button>');
  await page.locator("#b").click({ timeout: 5000 });
  await expect(page.locator("#b")).toHaveText("ok");
  const clicked = await page.locator("#b").evaluate(el => el.dataset.clicked = "yes");
  expect(clicked).toBe("yes");
});
