import { expect, test } from "../fixtures/auth.fixture";
import { CUSTOMER_1 } from "../fixtures/users";
import { buildCampaign, US_LOCATIONS } from "../data/campaign.factory";
import { CampaignsListPage } from "../pages/campaigns-list.page";
import { CampaignFormPage } from "../pages/campaign-form.page";
import { createCampaignViaUi } from "../support/campaigns";

test.use({ storageState: CUSTOMER_1.storageState });

// buildCampaign() picks one location at random, so other specs cover only one per run.
// One test per location guarantees every supported geography variant (full state names,
// the abbreviation and DC) round-trips through the form on every run.
/** Notes for the special variants in the test name; full state names need none. */
const VARIANT_NOTES: Record<string, string> = {
  VA: " (state abbreviation)",
  "District of Columbia": " (DC)",
};

test.describe("Geography saves and reopens for every supported location", () => {
  for (const location of US_LOCATIONS) {
    const name = `${location.city}, ${location.state}${VARIANT_NOTES[location.state] ?? ""}`;
    test(name, async ({ page }) => {
      const campaign = buildCampaign({ ...location });
      await createCampaignViaUi(page, campaign);

      const list = new CampaignsListPage(page);
      await list.openCampaign(campaign.name);
      const form = new CampaignFormPage(page);
      await expect(form.editHeading).toBeVisible();

      const { country, state, city, zipCode } = await form.readValues();
      expect({ country, state, city, zipCode }).toEqual({
        country: "United States",
        ...location,
      });
    });
  }
});
