import dayjs from "dayjs";
import { expect, test } from "../fixtures/auth.fixture";
import { CUSTOMER_1 } from "../fixtures/users";
import { buildCampaign } from "../data/campaign.factory";
import { CAMPAIGNS_LIST_URL, CampaignsListPage } from "../pages/campaigns-list.page";
import { CampaignFormPage } from "../pages/campaign-form.page";

const CREATE_URL = /\/customer\/campaigns\/create$/;

test.use({ storageState: CUSTOMER_1.storageState });

test.describe("Campaign form validation", () => {
  let form: CampaignFormPage;

  test.beforeEach(async ({ page }) => {
    form = new CampaignFormPage(page);
    await form.gotoCreate();
  });

  test("submitting an empty form shows the required-field errors", async ({ page }) => {
    await form.submit();

    // Gender defaults to "Any" and the dates default to today/tomorrow, so they have no error.
    const required = ["Name", "Budget", "Publishers", "Devices", "Ages", "Country", "State", "City", "Zip Code"];
    for (const label of required) {
      await expect(form.fieldError(label), `${label} error`).toHaveText(`${label} is required.`);
    }
    await expect(page).toHaveURL(CREATE_URL);
  });

  test(
    "submitting an empty form moves focus to the first invalid field",
    {
      tag: "@bug",
      annotation: { type: "issue", description: "FINDINGS.md F-05" },
    },
    async () => {
      // Fails until F-05 is fixed: the MUI wrappers don't pass react-hook-form's ref to the
      // <input>, so its focus-on-error call has no effect and focus stays on the button.
      await form.submit();
      await form.fieldError("Name").waitFor();

      // One-shot check: validation has settled, so don't let expect() retry.
      const nameFocused = await form
        .textField("Name")
        .evaluate((input) => input === document.activeElement);
      expect(nameFocused, "focus should move to Name, the first invalid field (F-05)").toBe(true);
    },
  );

  test("an end date before the start date is rejected", async ({ page }) => {
    const campaign = buildCampaign();
    await form.fill({
      ...campaign,
      startDate: campaign.startDate.add(7, "day"),
      endDate: campaign.startDate.add(1, "day"),
    });
    await form.submit();

    await expect(form.fieldError("End Date")).toHaveText("End date must be on or after start date.");
    await expect(page).toHaveURL(CREATE_URL);
  });

  test("a whitespace-only name is rejected", async ({ page }) => {
    // The schema trims before its min(1) check, so "   " counts as empty.
    await form.fill(buildCampaign({ name: "   " }));
    await form.submit();

    await expect(form.fieldError("Name")).toHaveText("Name is required.");
    await expect(page).toHaveURL(CREATE_URL);
  });

  const invalidZips = [
    { value: "123", reason: "3 digits" },
    { value: "abcde", reason: "letters" },
  ];

  for (const { value, reason } of invalidZips) {
    test(`a ZIP code with ${reason} is rejected`, async () => {
      await form.fill({ zipCode: value });
      await form.textField("Zip Code").blur(); // the form validates on blur

      await expect(form.fieldError("Zip Code")).toBeVisible();
    });
  }

  // The bug tests below submit an otherwise valid form, so there is always a settled
  // outcome to wait for: either the field error or the redirect to the list.

  // The requirements don't define budget rules. Assumption (documented in the README):
  // a budget must be a whole or decimal number greater than zero.
  const invalidBudgets = [
    { value: "abc", reason: "not a number" },
    { value: "-100", reason: "negative" },
    { value: "0", reason: "zero" },
  ];

  for (const { value, reason } of invalidBudgets) {
    test(
      `budget "${value}" (${reason}) is rejected`,
      {
        tag: "@bug",
        annotation: { type: "issue", description: "FINDINGS.md F-03" },
      },
      async ({ page }) => {
        // Fails until F-03 is fixed: the budget regex /[0-9]*/ has no anchors and matches anything.
        // Uses the create form: saving on the edit form is affected by F-02.
        const list = new CampaignsListPage(page);
        await form.fill(buildCampaign({ budget: value }));
        await form.submit();

        await form.fieldError("Budget").or(list.heading).waitFor();
        // One-shot checks: the outcome is already settled, so don't let expect() retry.
        expect(
          await form.fieldError("Budget").isVisible(),
          `budget "${value}" (${reason}) must be rejected (F-03)`,
        ).toBe(true);
        expect(page.url(), "should stay on the create page").toMatch(CREATE_URL);
      },
    );
  }

  test(
    "a ZIP+4 code is accepted",
    {
      tag: "@bug",
      annotation: { type: "issue", description: "FINDINGS.md F-03" },
    },
    async ({ page }) => {
      // Fails until F-03 is fixed: the zip regex expects "-" plus 3 digits instead of 4.
      const list = new CampaignsListPage(page);
      // Pin the location so the ZIP+4 is real and matches its city and state.
      await form.fill(
        buildCampaign({ city: "Parker", state: "Colorado", zipCode: "80134-1234" }),
      );
      await form.submit();

      await form.fieldError("Zip Code").or(list.heading).waitFor();
      // One-shot checks: the outcome is already settled, so don't let expect() retry.
      expect(await form.fieldError("Zip Code").isVisible(), 'ZIP+4 "80134-1234" must be accepted (F-03)').toBe(
        false,
      );
      expect(page.url(), "should redirect to the campaigns list").toMatch(CAMPAIGNS_LIST_URL);
    },
  );

  test(
    "a start date in the past is rejected",
    {
      tag: "@bug",
      annotation: { type: "issue", description: "FINDINGS.md F-03" },
    },
    async ({ page }) => {
      // Fails until F-03 is fixed: disablePast only greys out the calendar; typed past
      // dates pass, because the schema only checks end > start.
      const list = new CampaignsListPage(page);
      const today = dayjs();
      await form.fill(
        buildCampaign({
          startDate: today.subtract(30, "day"),
          endDate: today.subtract(1, "day"),
        }),
      );
      await form.submit();

      await form.fieldError("Start Date").or(list.heading).waitFor();
      // One-shot checks: the outcome is already settled, so don't let expect() retry.
      expect(
        await form.fieldError("Start Date").isVisible(),
        "a start date 30 days ago must be rejected (F-03)",
      ).toBe(true);
      expect(page.url(), "should stay on the create page").toMatch(CREATE_URL);
    },
  );
});
