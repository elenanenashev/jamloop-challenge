import dayjs, { Dayjs } from "dayjs";
// Read-only imports of the app's enums, so test options always match the form's options.
import { CampaignDevices, CampaignPublishers } from "@/types/campaign";
import { TargetDemographyAges, TargetDemographyGenders } from "@/types/target-demography";
import { rngForTest } from "./random";

export type Publisher = `${CampaignPublishers}`;
export type Device = `${CampaignDevices}`;
export type AgeRange = `${TargetDemographyAges}`;
export type Gender = `${TargetDemographyGenders}`;

export const PUBLISHERS = Object.values(CampaignPublishers) as Publisher[];
export const DEVICES = Object.values(CampaignDevices) as Device[];
export const AGE_RANGES = Object.values(TargetDemographyAges) as AgeRange[];
export const GENDERS = Object.values(TargetDemographyGenders) as Gender[];

/**
 * Real, consistent US city/state/ZIP combinations, one per state. F-03 shows the app doesn't
 * check that geography fields agree, so the tests keep the data realistic themselves.
 * The list mixes full state names, an abbreviation (VA) and DC on purpose: the requirements
 * don't say whether State is a code or a full name (FINDINGS.md Open questions, "State").
 */
export const US_LOCATIONS = [
  { city: "Parker", state: "Colorado", zipCode: "80134" },
  { city: "Charleston", state: "West Virginia", zipCode: "25301" },
  { city: "Austin", state: "Texas", zipCode: "78701" },
  { city: "Seattle", state: "Washington", zipCode: "98101" },
  { city: "Boston", state: "Massachusetts", zipCode: "02108" },
  { city: "Washington", state: "District of Columbia", zipCode: "20001" },
  { city: "Richmond", state: "VA", zipCode: "23218" },
] as const;

/** What a test enters into the campaign form. */
export type CampaignData = {
  name: string;
  budget: string;
  startDate: Dayjs;
  endDate: Dayjs;
  publishers: Publisher[];
  devices: Device[];
  gender: Gender;
  ages: AgeRange[];
  country: string;
  state: string;
  city: string;
  zipCode: string;
};

/**
 * "E2E <timestamp>-<random>": unique across parallel workers sharing one in-memory DB.
 * Deliberately not seeded: a replayed or retried test must still get a new name.
 */
export function uniqueCampaignName(prefix = "E2E"): string {
  return `${prefix} ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * A valid campaign with seeded random values (see random.ts; replay with TEST_SEED).
 * Dates are computed at run time: the pickers disallow past dates.
 */
export function buildCampaign(overrides: Partial<CampaignData> = {}): CampaignData {
  const rng = rngForTest();
  const startDate = dayjs().add(rng.int(0, 14), "day");
  const location = rng.pick(US_LOCATIONS);
  return {
    name: uniqueCampaignName(),
    budget: String(rng.int(100, 100_000)),
    startDate,
    endDate: startDate.add(rng.int(1, 60), "day"),
    publishers: rng.sample(PUBLISHERS),
    devices: rng.sample(DEVICES),
    gender: rng.pick(GENDERS),
    ages: rng.sample(AGE_RANGES),
    // US-only geography is an assumption (see F-03 and the README).
    country: "United States",
    ...location,
    ...overrides,
  };
}
