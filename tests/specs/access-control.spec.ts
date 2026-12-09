import fs from "node:fs";
import { BrowserContext } from "@playwright/test";
import { expect, test } from "../fixtures/auth.fixture";
import { CUSTOMER_1, CUSTOMER_2 } from "../fixtures/users";
import { buildCampaign } from "../data/campaign.factory";
import { CampaignsListPage } from "../pages/campaigns-list.page";
import { CampaignFormPage } from "../pages/campaign-form.page";
import { LoginPage } from "../pages/login.page";
import { createCampaignViaUi } from "../support/campaigns";

type Cookies = Parameters<BrowserContext["addCookies"]>[0];

/** A seeded campaign owned by customer 2 (src/lib/mock-db.ts). Read only, never edited. */
const CUSTOMER_2_SEEDED_CAMPAIGN = "Campaign Three";

/** The session as JSON if `value` is a URL-encoded JSON object with an "id", else undefined. */
function parseSession(value: string): Record<string, unknown> | undefined {
  try {
    const parsed: unknown = JSON.parse(decodeURIComponent(value));
    return parsed && typeof parsed === "object" && "id" in parsed
      ? (parsed as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The cookies saved in `storageStatePath`, with the session cookie's user id set to `id`.
 * The session cookie is found by its content, so its name, domain, path and flags all
 * come from the stored cookie rather than hard-coded values.
 */
function cookiesWithSessionId(storageStatePath: string, id: string): Cookies {
  const { cookies } = JSON.parse(fs.readFileSync(storageStatePath, "utf8")) as { cookies: Cookies };
  let found = false;
  const result = cookies.map((cookie) => {
    const session = parseSession(cookie.value);
    if (!session) return cookie;
    found = true;
    return { ...cookie, value: encodeURIComponent(JSON.stringify({ ...session, id })) };
  });
  if (!found) throw new Error(`No session cookie (JSON with an "id") in ${storageStatePath}`);
  return result;
}

test.describe("Access control between customers", () => {
  test("customer 2's list does not show a campaign created by customer 1", async ({
    customer1Page,
    customer2Page,
  }) => {
    const campaign = buildCampaign();
    await createCampaignViaUi(customer1Page, campaign);

    const list = new CampaignsListPage(customer2Page);
    await list.goto();
    await expect(list.row(campaign.name)).toHaveCount(0);
  });

  test(
    "customer 2 cannot open customer 1's campaign by URL",
    {
      tag: "@bug",
      annotation: { type: "issue", description: "FINDINGS.md F-01" },
    },
    async ({ customer1Page, customer2Page }) => {
      // Fails until F-01 is fixed: getCampaignById() ignores the user id.
      // Customer 1 creates the campaign here, so the test doesn't depend on seed ids.
      const campaign = buildCampaign();
      const id = await createCampaignViaUi(customer1Page, campaign);

      await customer2Page.goto(`/customer/campaigns/${id}`);
      const notFound = customer2Page.getByRole("heading", { level: 1, name: "Oops!" });
      const form = new CampaignFormPage(customer2Page);

      await notFound.or(form.editHeading).waitFor();
      // One-shot checks: the outcome is already settled, so don't let expect() retry.
      expect(
        await form.editHeading.isVisible(),
        "customer 2 must not see the edit form for customer 1's campaign (F-01)",
      ).toBe(false);
      expect(await notFound.isVisible(), "should show the not-found page").toBe(true);
    },
  );

  test(
    "a tampered session id is not honored",
    {
      tag: "@bug",
      annotation: { type: "issue", description: "FINDINGS.md F-10" },
    },
    async ({ browser, baseURL, customer2Page }) => {
      // Fails until F-10 is fixed: the session cookie is plain JSON, read back without
      // verification, so editing its "id" makes the server treat the user as customer 2.

      // Control: the locator matches on customer 2's own list, so the absence check
      // below can't pass vacuously.
      const ownList = new CampaignsListPage(customer2Page);
      await ownList.goto();
      await expect(ownList.campaignLink(CUSTOMER_2_SEEDED_CAMPAIGN)).toBeVisible();

      // Customer 1's session with the id changed to customer 2's.
      const context = await browser.newContext({ baseURL });
      try {
        await context.addCookies(cookiesWithSessionId(CUSTOMER_1.storageState, CUSTOMER_2.id));
        const page = await context.newPage();
        const list = new CampaignsListPage(page);
        const loginPage = new LoginPage(page);
        await page.goto("/customer/campaigns");

        // Correct outcomes: the session is rejected (login page) or still customer 1's.
        await list.table.or(loginPage.heading).waitFor();
        // One-shot check: the page has settled, so don't let expect() retry.
        expect(
          await list.campaignLink(CUSTOMER_2_SEEDED_CAMPAIGN).isVisible(),
          `a session edited to id "${CUSTOMER_2.id}" must not show customer 2's campaigns (F-10)`,
        ).toBe(false);
      } finally {
        await context.close();
      }
    },
  );
});
