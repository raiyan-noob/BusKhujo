import { expect, test } from "@playwright/test";

test.describe("TASK-022: Responsive EN/BN, Print & Security Regression Suite", () => {
  test("TC-049: renders Home, Search, and Auth routes with zero horizontal overflow at 360px/desktop in EN and BN", async ({
    page,
  }) => {
    const routes = [
      "/",
      "/search?from=dhaka&to=coxs-bazar&date=2099-12-20",
      "/auth/login",
      "/auth/register",
    ];

    for (const route of routes) {
      await page.goto(route, { waitUntil: "domcontentloaded" });

      if (route === "/") {
        await expect(page.getByRole("link", { name: "My Bookings" })).toHaveCount(0);
      }
      if (route === "/auth/register") {
        await expect(page.getByRole("tab", { name: "Customer (Passenger)" })).toBeVisible();
        await expect(page.getByRole("tab", { name: "Bus Operator" })).toBeVisible();
      }

      const enOverflow = await page.evaluate(() => {
        return document.documentElement.scrollWidth > document.documentElement.clientWidth;
      });
      expect(enOverflow).toBe(false);

      // Toggle to Bangla and verify re-render & zero overflow
      const bnBtn = page.getByRole("button", { name: "বাং", exact: true });
      if (await bnBtn.isVisible()) {
        await bnBtn.click();
        const bnOverflow = await page.evaluate(() => {
          return document.documentElement.scrollWidth > document.documentElement.clientWidth;
        });
        expect(bnOverflow).toBe(false);
        await page.getByRole("button", { name: "EN", exact: true }).click();
      }

      if (route === "/") {
        const darkBtn = page.getByRole("button", { name: /dark mode/i });
        await darkBtn.click();
        await expect(page.locator("html")).toHaveClass(/dark/);
        const lightBtn = page.getByRole("button", { name: /light mode/i });
        await lightBtn.click();
        await expect(page.locator("html")).not.toHaveClass(/dark/);
      }
    }
  });

  test("TC-045: open-redirect protection keeps evil external targets blocked on login page", async ({
    page,
  }) => {
    await page.goto("/auth/login?redirect=https://evil.example");
    const registerLink = page.getByRole("link", { name: /create|নিবন্ধন/i }).first();
    const href = await registerLink.getAttribute("href");
    expect(href || "").not.toContain("evil.example");
  });

  test("TC-050: print media hides top navbar cleanly", async ({ page }) => {
    await page.goto("/");
    await page.emulateMedia({ media: "print" });
    const header = page.locator("header").first();
    await expect(header).toBeHidden();
  });
});
