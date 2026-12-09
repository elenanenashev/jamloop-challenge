import { expect, Locator, Page } from "@playwright/test";
import { Dayjs } from "dayjs";
import { CampaignData } from "../data/campaign.factory";
import { CAMPAIGNS_LIST_URL } from "./campaigns-list.page";

/** The app uses the default dayjs locale (en), so the date fields show MM/DD/YYYY. */
export const FORM_DATE_FORMAT = "MM/DD/YYYY";

/** Form contents as read back from the page: plain strings, dates as the field text. */
export type CampaignFormValues = {
  [K in keyof CampaignData]: CampaignData[K] extends unknown[] ? string[] : string;
};

export function toFormValues(campaign: CampaignData): CampaignFormValues {
  return {
    ...campaign,
    startDate: campaign.startDate.format(FORM_DATE_FORMAT),
    endDate: campaign.endDate.format(FORM_DATE_FORMAT),
  };
}

const TEXT_FIELDS = {
  name: "Name",
  budget: "Budget",
  country: "Country",
  state: "State",
  city: "City",
  zipCode: "Zip Code",
} as const;

const MULTI_SELECTS = {
  publishers: "Publishers",
  devices: "Devices",
  ages: "Ages",
} as const;

/** The form's section titles (h2), in order. */
export const CAMPAIGN_FORM_SECTIONS = ["Campaign Details", "Demographic", "Geography"] as const;

/** Every field label: inputs found by label (text and date fields) and MUI selects (comboboxes). */
export const CAMPAIGN_FORM_LABELS = {
  inputs: [...Object.values(TEXT_FIELDS), "Start Date", "End Date"],
  selects: [...Object.values(MULTI_SELECTS), "Gender"],
} as const;

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** One page object for create and edit: both pages render the same BaseCampaignForm. */
export class CampaignFormPage {
  readonly form: Locator;
  readonly createHeading: Locator;
  readonly editHeading: Locator;
  readonly submitButton: Locator;
  readonly createButton: Locator;

  constructor(readonly page: Page) {
    const main = page.getByRole("main");
    this.form = main.locator("form");
    this.createHeading = main.getByRole("heading", { level: 1, name: "Create a new campaign" });
    this.editHeading = main.getByRole("heading", { level: 1, name: "Edit campaign" });
    // "Create Campaign" on the create page, "Save Campaign" on the edit page.
    this.submitButton = this.form.getByRole("button", { name: /^(Create|Save) Campaign$/ });
    this.createButton = this.form.getByRole("button", { name: "Create Campaign", exact: true });
  }

  async gotoCreate() {
    await this.page.goto("/customer/campaigns/create");
    await this.waitForReady(this.createHeading);
  }

  async gotoEdit(id: string) {
    await this.page.goto(`/customer/campaigns/${id}`);
    await this.waitForReady(this.editHeading);
  }

  private async waitForReady(heading: Locator) {
    await expect(heading).toBeVisible();
    // Submit is a React onClick; before hydration a click does a native GET submit.
    // The app exposes no readiness signal (F-04), so wait for the network to go quiet.
    await this.page.waitForLoadState("networkidle");
  }

  // --- Locators ---

  sectionTitle(title: string): Locator {
    return this.form.getByRole("heading", { level: 2, name: title, exact: true });
  }

  textField(label: string): Locator {
    return this.form.getByLabel(label, { exact: true });
  }

  /** MUI Select: a combobox named by its label plus the current value, so match the prefix. */
  select(label: string): Locator {
    return this.form.getByRole("combobox", { name: new RegExp(`^${escapeRegExp(label)}`) });
  }

  /**
   * Inline error under a field. Errors are a plain FormHelperText with no role and,
   * for selects, no aria-describedby link (F-04), so find the field's FormControl by
   * its <label> and take its helper text.
   */
  fieldError(label: string): Locator {
    return this.form
      .locator(".MuiFormControl-root")
      .filter({
        has: this.page.locator("label", { hasText: new RegExp(`^${escapeRegExp(label)}$`) }),
      })
      .locator(".MuiFormHelperText-root");
  }

  // --- Actions ---

  /** Fills only the fields present in `data`, so it also works for partial edits. */
  async fill(data: Partial<CampaignData>) {
    for (const key of Object.keys(TEXT_FIELDS) as (keyof typeof TEXT_FIELDS)[]) {
      const value = data[key];
      if (value !== undefined) await this.textField(TEXT_FIELDS[key]).fill(value);
    }
    if (data.startDate) await this.setDate("Start Date", data.startDate);
    if (data.endDate) await this.setDate("End Date", data.endDate);
    for (const key of Object.keys(MULTI_SELECTS) as (keyof typeof MULTI_SELECTS)[]) {
      const values = data[key];
      if (values) await this.setOptions(MULTI_SELECTS[key], values);
    }
    if (data.gender) await this.chooseOption("Gender", data.gender);
  }

  /**
   * MUI date field: select all sections, then type the digits; the field moves through
   * month, day and year by itself. Calendar clicks are avoided on purpose.
   */
  async setDate(label: string, date: Dayjs) {
    const input = this.textField(label);
    await input.click();
    await input.press("ControlOrMeta+a");
    await input.pressSequentially(date.format("MMDDYYYY"));
    await expect(input).toHaveValue(date.format(FORM_DATE_FORMAT));
  }

  /**
   * MUI multi-select: open it, click each option that is not yet selected in the
   * listbox (rendered in a portal outside the form), then close it with Escape.
   * Options already selected are left as they are; nothing is deselected.
   */
  async chooseOptions(label: string, options: string[]) {
    const listbox = await this.openListbox(label);
    for (const name of options) {
      const option = listbox.getByRole("option", { name, exact: true });
      if ((await option.getAttribute("aria-selected")) !== "true") await option.click();
    }
    await this.page.keyboard.press("Escape");
    await expect(listbox).toBeHidden();
  }

  /**
   * MUI multi-select, exact: deselect every option not in `options`, then select the
   * missing ones in the given order. The select keeps kept values in place and appends
   * new picks, so the result is [kept, in their old order] + [new, in `options` order].
   */
  async setOptions(label: string, options: string[]) {
    const listbox = await this.openListbox(label);
    for (const option of await listbox.getByRole("option").all()) {
      const name = (await option.innerText()).trim();
      const selected = (await option.getAttribute("aria-selected")) === "true";
      if (selected && !options.includes(name)) await option.click();
    }
    for (const name of options) {
      const option = listbox.getByRole("option", { name, exact: true });
      if ((await option.getAttribute("aria-selected")) !== "true") await option.click();
    }
    await this.page.keyboard.press("Escape");
    await expect(listbox).toBeHidden();
  }

  /** MUI multi-select: deselect every option, leaving the field empty. */
  async clearOptions(label: string) {
    await this.setOptions(label, []);
  }

  /** MUI single select: clicking an option closes the listbox. */
  async chooseOption(label: string, option: string) {
    const listbox = await this.openListbox(label);
    await listbox.getByRole("option", { name: option, exact: true }).click();
    await expect(listbox).toBeHidden();
  }

  private async openListbox(label: string): Promise<Locator> {
    await this.select(label).click();
    const listbox = this.page.getByRole("listbox", { name: label, exact: true });
    await expect(listbox).toBeVisible();
    return listbox;
  }

  async submit() {
    await this.submitButton.click();
  }

  /** For flows expected to succeed: both create and save redirect to the list. */
  async submitAndWaitForList() {
    await this.submit();
    await expect(this.page).toHaveURL(CAMPAIGNS_LIST_URL);
  }

  // --- Reading values (one-shot) ---

  /** Chip labels shown in a multi-select. Chips have no role, so this uses MUI's class. */
  async chips(label: string): Promise<string[]> {
    return this.select(label).locator(".MuiChip-label").allInnerTexts();
  }

  async readValues(): Promise<CampaignFormValues> {
    const text = (label: string) => this.textField(label).inputValue();
    return {
      name: await text("Name"),
      budget: await text("Budget"),
      startDate: await text("Start Date"),
      endDate: await text("End Date"),
      publishers: await this.chips("Publishers"),
      devices: await this.chips("Devices"),
      gender: (await this.select("Gender").innerText()).trim(),
      ages: await this.chips("Ages"),
      country: await text("Country"),
      state: await text("State"),
      city: await text("City"),
      zipCode: await text("Zip Code"),
    };
  }
}
