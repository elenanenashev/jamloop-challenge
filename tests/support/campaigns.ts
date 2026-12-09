import { expect, Page } from "@playwright/test";
import { CampaignData } from "../data/campaign.factory";
import { CampaignFormPage } from "../pages/campaign-form.page";
import { CampaignsListPage } from "../pages/campaigns-list.page";

/**
 * Creates a campaign through the create form and returns its id (read from the list link).
 * Setup goes through the UI because the app has no API for test data (F-04).
 */
export async function createCampaignViaUi(page: Page, campaign: CampaignData): Promise<string> {
  const form = new CampaignFormPage(page);
  await form.gotoCreate();
  await form.fill(campaign);
  await form.submitAndWaitForList();

  const list = new CampaignsListPage(page);
  await expect(list.row(campaign.name)).toBeVisible();
  return list.campaignIdFromRow(campaign.name);
}
