import { expect, test } from "../fixtures/auth.fixture";
import { CUSTOMER_1 } from "../fixtures/users";

const CAMPAIGNS_URL = /\/customer\/campaigns$/;
const LOGIN_URL = /\/login$/;

test.describe("Authentication", () => {
  test("valid login lands on the campaigns page", async ({ page, loginPage }) => {
    await loginPage.goto();
    await loginPage.login(CUSTOMER_1.username, CUSTOMER_1.password);

    await expect(page).toHaveURL(CAMPAIGNS_URL);
    await expect(
      page.getByRole("heading", { level: 1, name: "Campaigns", exact: true }),
    ).toBeVisible();
  });

  test("wrong password shows a generic error", async ({ page, loginPage }) => {
    await loginPage.goto();
    await loginPage.login(CUSTOMER_1.username, "WrongPassword1");

    await expect(loginPage.formError()).toBeVisible();
    await expect(page).toHaveURL(LOGIN_URL);
  });

  test("unknown user shows the same error (no user enumeration)", async ({
    page,
    loginPage,
  }) => {
    await loginPage.goto();
    await loginPage.login("nobody@test.com", CUSTOMER_1.password);

    await expect(loginPage.formError()).toBeVisible();
    await expect(page).toHaveURL(LOGIN_URL);
  });

  test("unauthenticated visit to campaigns redirects to login", async ({
    page,
    loginPage,
  }) => {
    await page.goto("/customer/campaigns");

    await expect(page).toHaveURL(LOGIN_URL);
    await expect(loginPage.heading).toBeVisible();
  });

  test(
    "password check is case-sensitive",
    {
      tag: "@bug",
      annotation: { type: "issue", description: "FINDINGS.md F-08" },
    },
    async ({ page, loginPage }) => {
      // Fails until F-08 is fixed: mock-auth-service lower-cases both sides before comparing.
      await loginPage.goto();
      await loginPage.login(CUSTOMER_1.username, CUSTOMER_1.password.toLowerCase());

      await loginPage.loginOutcome().waitFor();
      // One-shot checks: the outcome is already settled, so don't let expect() retry.
      expect(
        await loginPage.formError().isVisible(),
        "lowercase password must be rejected (F-08)",
      ).toBe(true);
      expect(page.url(), "should stay on /login").toMatch(LOGIN_URL);
    },
  );

  test("logout returns home and revokes access to campaigns", async ({
    customer1Page: page,
  }) => {
    await page.goto("/customer/campaigns");
    // Log Out is a client onClick handler; wait for hydration before clicking.
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Log Out" }).click();

    await expect(page).toHaveURL(/\/$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Elevate your brand with Connected TV" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign In" })).toBeVisible();

    await page.goto("/customer/campaigns");
    await expect(page).toHaveURL(LOGIN_URL);
  });
});
