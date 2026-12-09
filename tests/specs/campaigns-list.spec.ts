import { expect, test } from "../fixtures/auth.fixture";
import { CUSTOMER_1 } from "../fixtures/users";
import { CAMPAIGN_LIST_COLUMNS, CampaignsListPage } from "../pages/campaigns-list.page";

test.use({ storageState: CUSTOMER_1.storageState });

test.describe("Campaigns list", () => {
  test("the table shows the expected columns, in order", async ({ page }) => {
    const list = new CampaignsListPage(page);
    await list.goto();

    await expect(list.table.getByRole("columnheader")).toHaveText([...CAMPAIGN_LIST_COLUMNS]);
  });
});
