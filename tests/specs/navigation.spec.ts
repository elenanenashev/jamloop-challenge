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
