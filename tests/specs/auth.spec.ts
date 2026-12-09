import { expect, test } from "../fixtures/auth.fixture";
import { CUSTOMER_1 } from "../fixtures/users";
import { LoginPage } from "../pages/login.page";
import { SiteHeader } from "../pages/site-header";
import { CampaignsListPage } from "../pages/campaigns-list.page";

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

  test("submitting an empty login form shows required errors", async ({ page, loginPage }) => {
    await loginPage.goto();
    await loginPage.submitButton.click();

    // Messages from loginRequestSchema (src/features/auth/types/login-request.ts). Checked as
    // each input's accessible description: MUI links the helper text via aria-describedby.
    await expect(loginPage.username).toHaveAccessibleDescription("Username is required.");
    await expect(loginPage.password).toHaveAccessibleDescription("Password is required.");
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

  test(
    "login never puts credentials in the URL",
    {
      tag: "@bug",
      annotation: { type: "issue", description: "FINDINGS.md F-06" },
    },
    async ({ browser, baseURL }) => {
      // Fails until F-06 is fixed: the login form has no method or action, so without
      // JavaScript (or before hydration) the browser submits it as a GET request.
      const context = await browser.newContext({ baseURL, javaScriptEnabled: false });
      try {
        const page = await context.newPage();
        const loginPage = new LoginPage(page);
        await page.goto("/login");
        await loginPage.username.fill(CUSTOMER_1.username);
        await loginPage.password.fill(CUSTOMER_1.password);
        await loginPage.submitButton.click();
        await page.waitForLoadState("load");

        // One-shot checks: the native submit has settled, so don't let expect() retry.
        const url = page.url();
        expect(url, "the URL must not carry a password parameter (F-06)").not.toContain(
          "password=",
        );
        expect(url, "the URL must not contain the password (F-06)").not.toContain(
          CUSTOMER_1.password,
        );
      } finally {
        await context.close();
      }
    },
  );

  test("logout returns home and revokes access to campaigns", async ({
    customer1Page: page,
  }) => {
    const header = new SiteHeader(page);
    await page.goto("/customer/campaigns");
    // Control: the logged-in header locators match before logout, so the
    // "hidden" checks below can't pass vacuously.
    await expect(header.campaignsLink).toBeVisible();
    await expect(header.logOutButton).toBeVisible();
    // Log Out is a client onClick handler; wait for hydration before clicking.
    await page.waitForLoadState("networkidle");
    await header.logOutButton.click();

    await expect(page).toHaveURL(/\/$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Elevate your brand with Connected TV" }),
    ).toBeVisible();
    // The header switches to the logged-out state.
    await expect(header.signInLink).toBeVisible();
    await expect(header.logOutButton).toBeHidden();
    await expect(header.campaignsLink).toBeHidden();

    await page.goto("/customer/campaigns");
    await expect(page).toHaveURL(LOGIN_URL);
  });

  test("after logout, browser Back does not reveal the campaigns list", async ({
    customer1Page: page,
  }) => {
    // The logout test above uses a direct goto, which always hits the server and redirects.
    // Back can restore a page from history or the bfcache without a server request, which is
    // a different code path. This guards against a future change (bfcache, cache headers,
    // client routing) that lets Back reveal the authenticated page after logout.
    const header = new SiteHeader(page);
    const list = new CampaignsListPage(page);
    const loginPage = new LoginPage(page);
    // A seeded campaign of customer 1 (src/lib/mock-db.ts); read only, never edited.
    const seededCampaign = list.campaignLink("Campaign One");

    await page.goto("/customer/campaigns");
    // Control: the locator matches while logged in, so the absence check below
    // can't pass vacuously.
    await expect(seededCampaign).toBeVisible();

    // Log Out is a client onClick handler; wait for hydration before clicking.
    await page.waitForLoadState("networkidle");
    await header.logOutButton.click();
    await expect(page).toHaveURL(/\/$/);

    await page.goBack();
    await loginPage.heading.or(list.table).waitFor();

    // One-shot checks: the page has settled, so don't let expect() retry.
    expect(
      await seededCampaign.isVisible(),
      "Back after logout must not show the campaigns list",
    ).toBe(false);
    expect(page.url(), "Back after logout should end on /login").toMatch(LOGIN_URL);
  });
});
