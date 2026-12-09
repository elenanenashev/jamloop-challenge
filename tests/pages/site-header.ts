import { Locator, Page } from "@playwright/test";

/** The site header (<header>, role "banner"): logo and account links, shared by every page. */
export class SiteHeader {
  readonly logo: Locator;
  readonly logoLink: Locator;
  readonly signInLink: Locator;
  readonly campaignsLink: Locator;
  readonly logOutButton: Locator;

  constructor(readonly page: Page) {
    const banner = page.getByRole("banner");
    this.logo = banner.getByRole("img", { name: "JamLoop", exact: true });
    this.logoLink = banner.getByRole("link", { name: "JamLoop", exact: true });
    // Sign In and Campaigns are <Link><Button/></Link>: a link and a button share the name (F-05).
    this.signInLink = banner.getByRole("link", { name: "Sign In", exact: true });
    this.campaignsLink = banner.getByRole("link", { name: "Campaigns", exact: true });
    this.logOutButton = banner.getByRole("button", { name: "Log Out", exact: true });
  }
}
