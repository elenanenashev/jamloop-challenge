import { expect, test } from "../fixtures/auth.fixture";
import { CUSTOMER_1 } from "../fixtures/users";
import {
  AGE_RANGES,
  buildCampaign,
  CampaignData,
  DEVICES,
  PUBLISHERS,
} from "../data/campaign.factory";
import { CampaignsListPage } from "../pages/campaigns-list.page";
import { CampaignFormPage, toFormValues } from "../pages/campaign-form.page";
import { createCampaignViaUi } from "../support/campaigns";
import { Page } from "@playwright/test";

test.use({ storageState: CUSTOMER_1.storageState });

/**
 * Creates `campaign`, then checks the list row and every field of the reopened form.
 * Start/End Date are deliberately not checked on the list: it renders dates in UTC
 * (FINDINGS.md F-07), so the expected value would depend on the time of day and the
 * machine's timezone. Dates are checked on the form instead.
 */
async function createAndVerify(page: Page, campaign: CampaignData) {
  await createCampaignViaUi(page, campaign);

  const list = new CampaignsListPage(page);
  expect(await list.rowCells(campaign.name)).toMatchObject({
    Name: campaign.name,
    Country: campaign.country,
    Publishers: campaign.publishers.join(", "),
    Devices: campaign.devices.join(", "),
  });

  await list.openCampaign(campaign.name);
  const form = new CampaignFormPage(page);
  await expect(form.editHeading).toBeVisible();
  expect(await form.readValues()).toEqual(toFormValues(campaign));
}

test.describe("Create campaign", () => {
  test("a valid campaign appears in the list and reopens with the entered values", async ({
    page,
  }) => {
    // Random (seeded) values for every field; all expectations derive from `campaign`.
    await createAndVerify(page, buildCampaign());
  });

  test("a campaign with every publisher, device and age range can be created", async ({
    page,
  }) => {
    // Random data covers subsets; this pins the "everything selected" boundary.
    await createAndVerify(
      page,
      buildCampaign({ publishers: PUBLISHERS, devices: DEVICES, ages: AGE_RANGES }),
    );
  });
});
