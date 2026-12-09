import { Locator, Page } from "@playwright/test";
import { SiteHeader } from "./site-header";

export class HomePage {
  readonly header: SiteHeader;
  readonly heading: Locator;
  readonly createCampaignLink: Locator;
  readonly headerSignInLink: Locator;

  constructor(readonly page: Page) {
    this.header = new SiteHeader(page);
    this.heading = page
      .getByRole("main")
      .getByRole("heading", { level: 1, name: "Elevate your brand with Connected TV" });
    // <Link><Button/></Link>: a link and a button share the name (F-05); target the link.
    this.createCampaignLink = page.getByRole("main").getByRole("link", { name: "Create a campaign" });
    this.headerSignInLink = this.header.signInLink;
  }

  async goto() {
    await this.page.goto("/");
  }
}
