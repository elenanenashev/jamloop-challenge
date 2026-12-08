import { expect, test as setup } from "@playwright/test";
import { LoginPage } from "../pages/login.page";
import { CUSTOMER_1, CUSTOMER_2 } from "../fixtures/users";

for (const user of [CUSTOMER_1, CUSTOMER_2]) {
  setup(`authenticate as ${user.username}`, async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.login(user.username, user.password);
    await expect(page).toHaveURL(/\/customer\/campaigns$/);

    await page.context().storageState({ path: user.storageState });
  });
}
