import { expect, test } from "../fixtures/auth.fixture";
import { CUSTOMER_1 } from "../fixtures/users";
import {
  AGE_RANGES,
  buildCampaign,
  CampaignData,
  DEVICES,
  GENDERS,
  PUBLISHERS,
  US_LOCATIONS,
} from "../data/campaign.factory";
import { differentSubset, rngForTest } from "../data/random";
import { CampaignsListPage } from "../pages/campaigns-list.page";
import { CampaignFormPage, FORM_DATE_FORMAT, toFormValues } from "../pages/campaign-form.page";
import { createCampaignViaUi } from "../support/campaigns";

test.use({ storageState: CUSTOMER_1.storageState });

// Every test creates its own campaign; seeded campaigns are never edited.
test.describe("Edit campaign", () => {
  test("editing every field except dates and devices persists", async ({ page }) => {
    // Dates and devices are excluded because of F-02; its @bug tests below cover them.
    const rng = rngForTest();
    const original = buildCampaign();
    const fresh = buildCampaign({
      publishers: differentSubset(rng, PUBLISHERS, original.publishers),
      ages: differentSubset(rng, AGE_RANGES, original.ages),
      gender: rng.pick(GENDERS.filter((g) => g !== original.gender)),
      ...rng.pick(US_LOCATIONS.filter((l) => l.city !== original.city)),
    });
    const changes = {
      name: fresh.name,
      budget: fresh.budget === original.budget ? String(Number(fresh.budget) + 1) : fresh.budget,
      publishers: fresh.publishers,
      gender: fresh.gender,
      ages: fresh.ages,
      // Stays "United States" under the US-only assumption (see F-03 and the README).
      country: fresh.country,
      state: fresh.state,
      city: fresh.city,
      zipCode: fresh.zipCode,
    };
    const edited: CampaignData = { ...original, ...changes };
    const id = await createCampaignViaUi(page, original);

    const form = new CampaignFormPage(page);
    await form.gotoEdit(id);
    await form.fill(changes);
    await form.submitAndWaitForList();

    const list = new CampaignsListPage(page);
    await expect(list.row(edited.name)).toBeVisible();
    await expect(list.row(original.name)).toHaveCount(0);
    expect(await list.rowCells(edited.name)).toMatchObject({
      Name: edited.name,
      Country: edited.country,
      Publishers: edited.publishers.join(", "),
    });

    await form.gotoEdit(id);
    // Every field except the dates, which F-02 swaps on save.
    const { startDate: _start, endDate: _end, ...actual } = await form.readValues();
    const { startDate: _s, endDate: _e, ...expected } = toFormValues(edited);
    expect(actual).toEqual(expected);
  });

  test(
    "saving without changes keeps start before end",
    {
      tag: "@bug",
      annotation: { type: "issue", description: "FINDINGS.md F-02" },
    },
    async ({ page }) => {
      // Fails until F-02 is fixed: updateCampaign() swaps startDate and endDate.
      const campaign = buildCampaign();
      const id = await createCampaignViaUi(page, campaign);

      const form = new CampaignFormPage(page);
      await form.gotoEdit(id);
      await form.submitAndWaitForList();

      const list = new CampaignsListPage(page);
      await expect(list.row(campaign.name)).toBeVisible();
      // Settled: one-shot checks from here on.
      const cells = await list.rowCells(campaign.name);
      // The list shows UTC dates (F-07), but both dates shift the same way, so
      // their order is still meaningful. YYYY-MM-DD strings compare correctly.
      expect
        .soft(
          cells["Start Date"] < cells["End Date"],
          `list should show start before end, got ${cells["Start Date"]} / ${cells["End Date"]} (F-02)`,
        )
        .toBe(true);

      await form.gotoEdit(id);
      const { startDate, endDate } = await form.readValues();
      expect({ startDate, endDate }, "reopened form should keep the entered dates (F-02)").toEqual({
        startDate: campaign.startDate.format(FORM_DATE_FORMAT),
        endDate: campaign.endDate.format(FORM_DATE_FORMAT),
      });
    },
  );

  test(
    "adding a device persists it",
    {
      tag: "@bug",
      annotation: { type: "issue", description: "FINDINGS.md F-02" },
    },
    async ({ page }) => {
      // Fails until F-02 is fixed: updateCampaign() always keeps the existing devices.
      // Start with at most all-but-one device, then add one the campaign doesn't have yet.
      const rng = rngForTest();
      const campaign = buildCampaign({ devices: rng.sample(DEVICES, 1, DEVICES.length - 1) });
      const added = rng.pick(DEVICES.filter((d) => !campaign.devices.includes(d)));
      // The select appends new picks, so the added device comes last.
      const expected = [...campaign.devices, added];
      const id = await createCampaignViaUi(page, campaign);

      const form = new CampaignFormPage(page);
      await form.gotoEdit(id);
      await form.chooseOptions("Devices", [added]);
      expect(await form.chips("Devices")).toEqual(expected);
      await form.submitAndWaitForList();

      const list = new CampaignsListPage(page);
      await expect(list.row(campaign.name)).toBeVisible();
      // Settled: one-shot checks from here on.
      const cells = await list.rowCells(campaign.name);
      expect.soft(cells.Devices, `list should show the added device "${added}" (F-02)`).toBe(
        expected.join(", "),
      );

      await form.gotoEdit(id);
      expect(
        await form.chips("Devices"),
        `reopened form should show the added device "${added}" (F-02)`,
      ).toEqual(expected);
    },
  );
});

// Parity with Create: the Edit form uses the same schema (updateCampaignFormSchema extends
// the create schema), so clearing a required field must block the save. Client-side
// validation stops it before the server action runs, so F-02 doesn't affect these tests.
test.describe("Edit enforces required fields", () => {
  const cases: { field: string; clear: (form: CampaignFormPage) => Promise<void> }[] = [
    { field: "Budget", clear: (form) => form.fill({ budget: "" }) },
    { field: "Devices", clear: (form) => form.clearOptions("Devices") },
    { field: "Publishers", clear: (form) => form.clearOptions("Publishers") },
  ];

  for (const { field, clear } of cases) {
    test(`clearing ${field} blocks the save`, async ({ page }) => {
      const id = await createCampaignViaUi(page, buildCampaign());
      const form = new CampaignFormPage(page);
      await form.gotoEdit(id);

      await clear(form);
      await form.submit();

      // The error appears only if client-side validation blocked the save; a save that
      // went through would redirect to the list instead. So check the error first.
      await expect(form.fieldError(field)).toHaveText(`${field} is required.`);
      await expect(form.editHeading).toBeVisible();
      await expect(page).toHaveURL(new RegExp(`/customer/campaigns/${id}$`));
    });
  }
});
