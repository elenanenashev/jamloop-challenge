import { expect, test } from "../fixtures/auth.fixture";
import { SiteHeader } from "../pages/site-header";
import { HomePage } from "../pages/home.page";
import { CAMPAIGN_LIST_COLUMNS, CampaignsListPage } from "../pages/campaigns-list.page";
import {
  CAMPAIGN_FORM_LABELS,
  CAMPAIGN_FORM_SECTIONS,
  CampaignFormPage,
} from "../pages/campaign-form.page";

/** The JamLoop logo is shown on every page and links home. */
async function expectLogo(header: SiteHeader) {
  await expect(header.logo).toBeVisible();
  await expect(header.logoLink).toHaveAttribute("href", "/");
}

test.describe("Each page renders its expected elements", () => {
  test("home (logged out)", async ({ page }) => {
    const home = new HomePage(page);
    await home.goto();

    await expectLogo(home.header);
    await expect(home.heading).toBeVisible();
    await expect(home.createCampaignLink).toBeVisible();
    await expect(home.header.signInLink).toBeVisible();
  });

  test("login", async ({ page, loginPage }) => {
    await loginPage.goto();

    await expectLogo(new SiteHeader(page));
    await expect(loginPage.formTitle).toBeVisible();
    await expect(loginPage.username).toBeVisible();
    await expect(loginPage.password).toBeVisible();
    await expect(loginPage.submitButton).toBeVisible();
    await expect(loginPage.forgotPasswordLink).toBeVisible();
  });

  test("campaigns list", async ({ customer1Page: page }) => {
    const header = new SiteHeader(page);
    const list = new CampaignsListPage(page);
    await list.goto();

    await expectLogo(header);
    await expect(header.campaignsLink).toBeVisible();
    await expect(header.logOutButton).toBeVisible();
    await expect(list.heading).toBeVisible();
    // Presence only: the description is marketing copy and its wording changes.
    await expect(list.description).toBeVisible();
    await expect(list.createCampaignLink).toBeVisible();
    await expect(list.table.getByRole("columnheader")).toHaveText([...CAMPAIGN_LIST_COLUMNS]);
  });

  test("create campaign form", async ({ customer1Page: page }) => {
    const form = new CampaignFormPage(page);
    await form.gotoCreate();

    await expectLogo(new SiteHeader(page));
    await expect(form.createHeading).toBeVisible();
    for (const title of CAMPAIGN_FORM_SECTIONS) {
      await expect(form.sectionTitle(title), `section "${title}"`).toBeVisible();
    }
    for (const label of CAMPAIGN_FORM_LABELS.inputs) {
      await expect(form.textField(label), `field "${label}"`).toBeVisible();
    }
    for (const label of CAMPAIGN_FORM_LABELS.selects) {
      await expect(form.select(label), `select "${label}"`).toBeVisible();
    }
    await expect(form.createButton).toBeVisible();
  });
});
