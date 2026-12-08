import { Browser, Page, test as base } from "@playwright/test";
import { LoginPage } from "../pages/login.page";
import { CUSTOMER_1, CUSTOMER_2 } from "./users";

type AuthFixtures = {
  loginPage: LoginPage;
  customer1Page: Page;
  customer2Page: Page;
};

async function pageWithState(
  browser: Browser,
  baseURL: string | undefined,
  storageState: string,
  use: (page: Page) => Promise<void>,
) {
  const context = await browser.newContext({ baseURL, storageState });
  const page = await context.newPage();
  await use(page);
  await context.close();
}

export const test = base.extend<AuthFixtures>({
  loginPage: async ({ page }, use) => {
    await use(new LoginPage(page));
  },
  customer1Page: async ({ browser, baseURL }, use) => {
    await pageWithState(browser, baseURL, CUSTOMER_1.storageState, use);
  },
  customer2Page: async ({ browser, baseURL }, use) => {
    await pageWithState(browser, baseURL, CUSTOMER_2.storageState, use);
  },
});

export { expect } from "@playwright/test";
