import { expect, Locator, Page } from "@playwright/test";

export const CAMPAIGNS_LIST_URL = /\/customer\/campaigns$/;
export const CAMPAIGN_EDIT_URL = /\/customer\/campaigns\/[^/]+$/;

/** The list's column headers, in order. Single source of truth for specs and rowCells(). */
export const CAMPAIGN_LIST_COLUMNS = [
  "Name",
  "Start Date",
  "End Date",
  "Country",
  "Publishers",
  "Devices",
] as const;
export type CampaignColumn = (typeof CAMPAIGN_LIST_COLUMNS)[number];

export class CampaignsListPage {
  readonly heading: Locator;
  readonly description: Locator;
  readonly table: Locator;
  readonly createCampaignLink: Locator;

  constructor(readonly page: Page) {
    const main = page.getByRole("main");
    this.heading = main.getByRole("heading", { level: 1, name: "Campaigns", exact: true });
    // The intro paragraph under the heading (the only <p> in <main>). Matched by role, not
    // text: it is marketing copy and changes often.
    this.description = main.getByRole("paragraph");
    this.table = main.getByRole("table", { name: "Campaigns Table" });
    // Rendered as <Link><Button/></Link>, so a link and a button share this name (F-05).
    this.createCampaignLink = main.getByRole("link", { name: "Create Campaign" });
  }

  async goto() {
    await this.page.goto("/customer/campaigns");
    await expect(this.table).toBeVisible();
  }

  campaignLink(name: string): Locator {
    return this.table.getByRole("link", { name, exact: true });
  }

  row(name: string): Locator {
    // `has` is matched inside each row, so the inner locator must start at the row
    // (page-rooted), not at main > table, or nothing ever matches.
    return this.table
      .getByRole("row")
      .filter({ has: this.page.getByRole("link", { name, exact: true }) });
  }

  /** One-shot read of a row's cells, keyed by column header text. */
  async rowCells(name: string): Promise<Record<CampaignColumn, string>> {
    const headers = (await this.table.getByRole("columnheader").allInnerTexts()).map((h) =>
      h.trim(),
    );
    const cells = await this.row(name).getByRole("cell").allInnerTexts();
    if (cells.length === 0) throw new Error(`No row for campaign "${name}"`);

    const result = {} as Record<CampaignColumn, string>;
    for (const column of CAMPAIGN_LIST_COLUMNS) {
      const index = headers.indexOf(column);
      if (index < 0) throw new Error(`Column "${column}" not found in ${headers.join(", ")}`);
      result[column] = cells[index].trim();
    }
    return result;
  }

  async openCampaign(name: string) {
    await this.campaignLink(name).click();
    await expect(this.page).toHaveURL(CAMPAIGN_EDIT_URL);
    // Save is a React onClick; wait for hydration (no readiness signal, F-04).
    await this.page.waitForLoadState("networkidle");
  }

  async campaignIdFromRow(name: string): Promise<string> {
    const href = await this.campaignLink(name).getAttribute("href");
    const id = href?.match(/\/customer\/campaigns\/([^/]+)$/)?.[1];
    if (!id) throw new Error(`Could not read campaign id from href "${href}"`);
    return id;
  }
}
