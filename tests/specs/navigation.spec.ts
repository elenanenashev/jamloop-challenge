import { expect, test } from "../fixtures/auth.fixture";
import { HomePage } from "../pages/home.page";
import { LoginPage } from "../pages/login.page";
import { CampaignFormPage } from "../pages/campaign-form.page";
import { CampaignsListPage } from "../pages/campaigns-list.page";

const LOGIN_URL = /\/login$/;
const CREATE_URL = /\/customer\/campaigns\/create$/;

test.describe("Navigation", () => {
  test.describe("logged out", () => {
    test('home "Create a campaign" leads to the login page', async ({ page, loginPage }) => {
      const home = new HomePage(page);
      await home.goto();
      await home.createCampaignLink.click();

      await expect(page).toHaveURL(LOGIN_URL);
      await expect(loginPage.heading).toBeVisible();
    });

    test('header "Sign In" leads to the login page', async ({ page, loginPage }) => {
      const home = new HomePage(page);
      await home.goto();
      await home.headerSignInLink.click();

      await expect(page).toHaveURL(LOGIN_URL);
      await expect(loginPage.heading).toBeVisible();
    });

    test(
      '"I forgot my password" leads to a password reset page',
      {
        tag: "@bug",
        annotation: { type: "issue", description: "FINDINGS.md F-09" },
      },
      async ({ page, loginPage }) => {
        // Fails until F-09 is fixed: the link is <Link href={""}>, so it just stays on /login.
        await loginPage.goto();
        await loginPage.forgotPasswordLink.click();
        await page.waitForLoadState("networkidle");

        // One-shot check: navigation has settled, so don't let expect() retry.
        expect(page.url(), '"I forgot my password" should leave /login (F-09)').not.toMatch(
          LOGIN_URL,
        );
      },
    );

    test("the edit page redirects to login when logged out", async ({ page }) => {
      // No middleware (FINDINGS.md F-04): this route is guarded only because it fetches the
      // campaign, and that data call reaches assertSession(). Guarding each protected route
      // individually catches a future page that forgets the check.
      await page.goto("/customer/campaigns/1");

      await expect(page).toHaveURL(LOGIN_URL);
    });

    test(
      "the create page redirects to login when logged out",
      {
        tag: "@bug",
        annotation: { type: "issue", description: "FINDINGS.md F-11" },
      },
      async ({ page, loginPage }) => {
        // Fails until F-11 is fixed: the create page makes no data call and there is no
        // middleware, so it never reaches assertSession() and renders the form.
        const form = new CampaignFormPage(page);
        await page.goto("/customer/campaigns/create");

        await loginPage.heading.or(form.createHeading).waitFor();
        // One-shot check: the page has settled, so don't let expect() retry.
        expect(page.url(), "a logged-out visit to the create page should end on /login (F-11)").toMatch(
          LOGIN_URL,
        );
      },
    );
  });

  test(
    'logged in: home "Create a campaign" opens the create form',
    {
      tag: "@bug",
      annotation: { type: "issue", description: "FINDINGS.md F-09" },
    },
    async ({ customer1Page: page }) => {
      // Fails until F-09 is fixed: the link points to /customer/campaigns (the list).
      const home = new HomePage(page);
      const form = new CampaignFormPage(page);
      const list = new CampaignsListPage(page);
      await home.goto();
      await home.createCampaignLink.click();

      await form.createHeading.or(list.heading).waitFor();
      // One-shot checks: the outcome is already settled, so don't let expect() retry.
      expect(page.url(), "should open the create form (F-09)").toMatch(CREATE_URL);
      expect(await form.createHeading.isVisible(), '"Create a new campaign" heading').toBe(true);
    },
  );
});
