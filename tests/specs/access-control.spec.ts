import { expect, test } from "../fixtures/auth.fixture";
import { buildCampaign } from "../data/campaign.factory";
import { CampaignsListPage } from "../pages/campaigns-list.page";
import { CampaignFormPage } from "../pages/campaign-form.page";
import { createCampaignViaUi } from "../support/campaigns";

test.describe("Access control between customers", () => {
  test("customer 2's list does not show a campaign created by customer 1", async ({
    customer1Page,
    customer2Page,
  }) => {
    const campaign = buildCampaign();
    await createCampaignViaUi(customer1Page, campaign);

    const list = new CampaignsListPage(customer2Page);
    await list.goto();
    await expect(list.row(campaign.name)).toHaveCount(0);
  });

  test(
    "customer 2 cannot open customer 1's campaign by URL",
    {
      tag: "@bug",
      annotation: { type: "issue", description: "FINDINGS.md F-01" },
    },
    async ({ customer1Page, customer2Page }) => {
      // Fails until F-01 is fixed: getCampaignById() ignores the user id.
      // Customer 1 creates the campaign here, so the test doesn't depend on seed ids.
      const campaign = buildCampaign();
      const id = await createCampaignViaUi(customer1Page, campaign);

      await customer2Page.goto(`/customer/campaigns/${id}`);
      const notFound = customer2Page.getByRole("heading", { level: 1, name: "Oops!" });
      const form = new CampaignFormPage(customer2Page);

      await notFound.or(form.editHeading).waitFor();
      // One-shot checks: the outcome is already settled, so don't let expect() retry.
      expect(
        await form.editHeading.isVisible(),
        "customer 2 must not see the edit form for customer 1's campaign (F-01)",
      ).toBe(false);
      expect(await notFound.isVisible(), "should show the not-found page").toBe(true);
    },
  );
});
