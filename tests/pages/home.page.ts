import { Locator, Page } from "@playwright/test";

export class HomePage {
  readonly heading: Locator;
  readonly createCampaignLink: Locator;
  readonly headerSignInLink: Locator;

  constructor(readonly page: Page) {
    this.heading = page
      .getByRole("main")
      .getByRole("heading", { level: 1, name: "Elevate your brand with Connected TV" });
    // <Link><Button/></Link>: a link and a button share the name (F-05); target the link.
    this.createCampaignLink = page.getByRole("main").getByRole("link", { name: "Create a campaign" });
    this.headerSignInLink = page.getByRole("banner").getByRole("link", { name: "Sign In" });
  }

  async goto() {
    await this.page.goto("/");
  }
}
