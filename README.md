# JamLoop SDET Challenge — Test Automation

This fork adds the E2E suite called for in the original "Production-ready checklist" ("Set up testing, E2E using Cypress or Playwright").

- `tests/` — Playwright + TypeScript UI tests (page objects, fixtures, seeded test data, specs).
- [FINDINGS.md](FINDINGS.md) — quality findings F-01 to F-11, open questions and UX recommendations.
- Current result: 51 tests (including 2 login setup steps). 36 pass; 15 are `@bug` tests that fail by design because they assert the correct behavior of open bugs: F-01 ×1, F-02 ×2, F-03 ×5, F-05 ×1, F-06 ×1, F-08 ×1, F-09 ×2, F-10 ×1, F-11 ×1. 0 flaky. About 35 s with 5 workers.
- The application code under `src/` is unchanged.

## a) Setup and running the tests

### Prerequisites

- Node.js 20+ (tested with 26.14.0).
- pnpm 9 (the repo pins 9.15.4).
- Newer pnpm (tested with 12) ignores `pnpm.onlyBuiltDependencies` in `package.json`, so `sharp` is not built. Create `pnpm-workspace.yaml` in the repo root:

  ```yaml
  packages:
    - "."
  allowBuilds:
    sharp: true
  ```

  Newer pnpm also rewrites peer suffixes in `pnpm-lock.yaml` (no version changes). Don't regenerate the lockfile with pnpm 9 afterwards: the repo lists `pnpm` itself as a dependency, and that breaks `node_modules`.

### Install

```bash
pnpm install
npx playwright install chromium
```

### Run

Playwright starts the app itself (`webServer` runs `pnpm dev`), so every run gets a fresh in-memory database. Stop any `pnpm dev` you started yourself first; port 3000 must be free.

```bash
npx playwright test                              # all tests, headless
npx playwright test --grep-invert @bug           # skip known-bug tests (the CI gate)
npx playwright test tests/specs/auth.spec.ts     # one spec
npx playwright test --headed                     # watch the browser
npx playwright test --ui                         # Playwright UI mode
TEST_SEED=123456 npx playwright test             # replay a run's random test data
npx playwright show-report                       # open the last HTML report
```

- Each run prints its seed (`Test data seed: TEST_SEED=...`); failed tests also show it in their output and in the HTML report.
- While `@bug` tests are red, every full local run opens the HTML report at the end. Add `--grep-invert @bug` or `--reporter=list` to avoid that.
- `CI=1 npx playwright test` simulates a CI run: 2 retries, no reuse of a running server, report not opened.

### Test accounts

| User         | Password  |
| ------------ | --------- |
| `1@test.com` | `Test123` |
| `2@test.com` | `Test123` |

## b) Why these workflows

I chose workflows by risk: what breaks the business or harms customers if it fails.

- **Authentication and session.** The gate to everything else, and a security boundary. Covers valid, invalid and empty login, the same error for unknown users (no user enumeration), redirect to login when logged out (checked per protected route, since there is no middleware: the create page does not redirect, F-11), logout revoking access and switching the header to the logged-out state, browser Back after logout not revealing the list, password case sensitivity (F-08), and that login never puts credentials in the URL, even with JavaScript disabled (F-06).
- **Customer data isolation.** This is a multi-tenant ad platform: budgets, targeting and schedules are confidential business data. A customer must not see another customer's campaigns in the list or by URL (F-01), or by editing the unsigned session cookie to another customer's id (F-10).
- **Create campaign.** The core revenue path. A valid campaign must appear in the list and reopen with exactly the values entered, including the maximum selection of publishers, devices and age ranges. Every supported location saves and reopens unchanged, including a state abbreviation (VA) and DC.
- **Edit campaign.** Live campaigns get edited; a save that silently changes data damages delivery and billing. Covers every editable field, plus dates and devices (F-02), and that Edit enforces the same required fields as Create (Budget, Devices, Publishers).
- **Form validation.** Bad input that gets through reaches billing and ad delivery. Covers required fields, whitespace-only names, date order, ZIP format, budget values and past start dates (F-03), and that focus moves to the first invalid field after a failed submit (F-05).
- **Navigation entry points.** The main ways into the app (home page, header, login page) must lead where they say (F-09).

**Deliberately not automated:**

- **F-07 (list dates in UTC).** The result depends on the time of day and the machine's timezone, so a test would pass or fail by the clock. Tests check dates on the form instead, and do not compare list dates with local dates. A reliable test needs a controlled clock and timezone (see c).
- **Multi-country geography.** The requirements don't say whether targeting is US-only or international, so there is no defined expected behavior to assert (F-03 item 5, Open questions).
- **F-04 (testability).** These notes describe the app's hooks for automation, not user behavior, so there is nothing for a test to assert.
- **F-05 issue 1 (double tab stops).** Checked manually with the keyboard; automating tab order is listed under c).
- **F-03 item 7 (same start and end date).** The date-only pickers keep each field's default time of day, and the rule compares full timestamps, so the result through the UI isn't deterministic. It needs a controlled clock (see c).

## Test design

- **Page objects** in `tests/pages` (header, login, home, campaigns list, campaign form). Specs read as user steps; locators and MUI handling live in one place.
- **Fixtures and saved sessions.** A setup project logs in once per customer and saves the session to `tests/.auth/`. Specs start already logged in; the `customer1Page` and `customer2Page` fixtures give one test both customers.
- **Seeded random data.** `tests/data/campaign.factory.ts` builds valid campaigns with varied values from one seed per run, reproducible with `TEST_SEED`. Publisher, device, age and gender options come from the app's own enums (read-only imports), so tests can't drift from the form.
- **Each test creates its own data.** The mock DB is shared in-memory state with no reset API. Tests create uniquely named campaigns (`E2E <timestamp>-<random>`) and never touch the seeded ones, so they run fully in parallel.
- **No cleanup needed today.** Playwright's `webServer` starts the app with a fresh in-memory DB for each run and stops it afterwards, and every test uses unique names, so no data carries over between runs. The exception is local reuse: if a `pnpm dev` you started is already on port 3000, Playwright reuses it and its data accumulates until you restart it (CI never reuses a server).
- **Role and label locators** (`getByRole`, `getByLabel`). The app has no test IDs, and `src/` was kept read-only. MUI multi-selects and date pickers are wrapped in page-object helpers.
- **Bug-test policy.** A test for an open bug asserts the correct behavior and fails (no `test.fail()`). It is tagged `@bug` and annotated with its finding ID (`FINDINGS.md F-xx`). It fails fast: it waits for the settled outcome, then makes one-shot checks, instead of a retrying assertion that runs out the timeout. CI excludes these tests with `--grep-invert @bug`.
- **Page-rendering smoke tests** (`page-rendering.spec.ts`) check each page's headings, controls and the logo by role and name. Long marketing copy is checked for presence only, not exact text.
- **Every variant, every run.** The factory picks one location at random, so `geography.spec.ts` runs one test per entry in `US_LOCATIONS`; the edit required-field checks are one parametrized test per field.
- **Controls for absence checks.** Before asserting that something is not shown (a customer 2 campaign, the logged-in header after logout), a test first proves the same locator matches when it is shown.
- **Single source of truth for list columns.** `CAMPAIGN_LIST_COLUMNS` in the list page object defines the column order; the column test and the row reader both use it.
- **Failure evidence.** Trace and screenshot are kept for every failed test.

## Decisions and assumptions

The requirements are intentionally ambiguous. Where a test needed an answer, I made one of these decisions:

- **US-only geography in test data.** Generated campaigns use real, consistent US city/state/ZIP combinations and Country "United States". The app doesn't check that the fields agree (F-03), so the tests keep the data realistic themselves.
- **Budget must be a number greater than 0.** Not stated in the requirements; zero, negative and non-numeric budgets are treated as invalid.
- **A start date in the past is invalid.** The intent is visible in the code: the date pickers use `disablePast`.
- **Bugs are documented and left failing,** not worked around. Where a passing test would otherwise touch a bug, it leaves that part out and says so (for example, the edit test excludes dates and devices, which F-02 covers).
- **Why bug tests fail visibly (not `test.fail()` / `test.skip()`).** The assertion is the same in all three options; only the reporting differs.
  - **Chosen: fail visibly.** A `@bug` test asserts the correct behavior, so red means a real, unfixed bug. The failure message and trace document it, and the test becomes a passing regression test once the bug is fixed. For this submission, the reviewer sees the real picture.
  - **`test.fail()`:** keeps the suite green while the bug exists, and reports red if the test unexpectedly passes (bug fixed). Good for keeping a team's everyday CI gate green, but it hides in the headline that bugs exist, so it suits a deliverable meant to surface bugs less well.
  - **`test.skip()`:** the test never runs, so it gives no signal and never says when the bug is fixed. The wrong tool for known bugs.
  - The `@bug` tag, CI's `--grep-invert @bug` gate and a non-blocking watch job (see e) give the same "alert when fixed" benefit without hiding the reds.
- **App code untouched.** No fixes and no added test IDs; poor testability is reported as F-04 instead.
- **Dates are computed at run time,** never hard-coded: seeded dates are relative to "now", and the pickers reject past dates.
- **Chromium only for now.** Firefox and WebKit projects are stubbed in `playwright.config.ts`.

What still needs a product decision is listed under "Open questions" in [FINDINGS.md](FINDINGS.md).

## c) What I would add with more time

- **Field-level boundary tests** (name length, budget decimals and limits, state format, postal codes) once the Open questions are decided.
- **Dates:** picking via the calendar, not only typing; impossible dates (02/30/2026) and far-future years; keyboard-only use of the calendar pop-up.
- **List behavior at scale** (order, search, sort, pagination, performance with many campaigns) once those features exist.
- **Clock-controlled same-day date test** (F-03 item 7, F-04): use Playwright's `page.clock` to freeze time so the form's two date defaults get equal timestamps, then check deterministically whether a campaign with the same start and end date is accepted.
- **F-07 timezone test** with a controlled server clock and timezone (for example `TZ` for the server and `timezoneId` for the browser).
- **Accessibility:** axe checks in the suite, an automated tab-order check (F-05 issue 1), plus manual keyboard and screen-reader passes. Lighthouse scored the create page 100 for accessibility, yet manual keyboard testing found F-05; automated scans alone are not enough.
- **Cross-browser and mobile:** Firefox, WebKit and mobile viewport projects.
- **API-level tests and API-based data setup,** if the app exposes an API. Today all setup goes through the UI.
- **Test data lifecycle (with a real backend).** Approaches, best first:
  1. Isolate instead of cleaning up: an ephemeral or containerized DB per run, a schema per worker, or a transaction per test that is rolled back.
  2. An API or test-only reset/seed endpoint, with teardown fixtures that track the records a test creates and delete them.
  3. Direct DB cleanup only as a fallback: against a dedicated test DB, filtered by the factory's `E2E ` name prefix.
  4. Deleting through the UI only if the app adds a delete feature.

  Rules: mark created data per test and run (name prefix, run ID), and never run destructive cleanup against shared or production data. See FINDINGS.md F-04.
- **Visual regression** for the list and the campaign form.
- **Performance smoke:** page load and save timings against a budget.

## d) Organizing hundreds of tests

- **Folders by feature/domain** (`specs/auth`, `specs/campaigns/create`, ...), with page objects and helpers shared across them.
- **Tags** for selection: `@smoke` (minutes, every deploy), `@regression`, `@bug`, `@a11y`. **Playwright projects** per browser and environment.
- **Layered fixtures:** base (seed, logging) → auth (per role) → domain (for example "a campaign that already exists").
- **Data builders and factories** with sensible defaults, so a test states only the values it cares about.
- **API-based setup** and a test-only reset/seed endpoint, so most tests skip UI setup and don't depend on shared state.
- **Shared helpers for MUI widgets** (multi-select, date picker, dialogs), used by every page object.
- **Naming and ownership:** test titles describe behavior ("rejects a negative budget"); each folder has an owning team (for example via CODEOWNERS).
- **Lint rules for tests:** no fixed waits (`waitForTimeout`), no `test.only`, no CSS/XPath selectors without a comment explaining why.
- **Flaky-test quarantine:** a quarantined test gets a tag, an owner and a fix-by date, and stays visible in reports.
- **Sharding** across CI machines, with merged reports.

## e) CI/CD integration

A pipeline for this repo:

1. **Every pull request (required check):**
   - `pnpm install --frozen-lockfile`, `npx playwright install --with-deps chromium`.
   - Build and serve the production build (`pnpm build && pnpm start`), not `pnpm dev`: the config's `webServer.command` would become configurable, for example through an environment variable.
   - Run `npx playwright test --grep-invert @bug` with `CI=1` (2 retries, no server reuse).
   - Upload the HTML report and traces as artifacts. Tests that pass only on retry are reported as flaky, not hidden.
   - Print the test-data seed in the log so any failure can be replayed with `TEST_SEED`.
2. **Known bugs (separate, non-blocking job):** `npx playwright test --grep @bug`. It alerts when a `@bug` test starts passing: the bug is fixed, so the tag and annotation are removed and the test joins the required gate.
3. **Nightly:** full regression on Chromium, Firefox and WebKit, sharded (`--shard=1/4` ...), with merged reports and a trend of failures and flaky tests.
4. **After each deploy:** a `@smoke` run against staging, with `baseURL` set from an environment variable instead of the hard-coded `localhost:3000`, and no `webServer`.

## Lessons learned

- **Prove that an absence check can fail.** A bug in the `row()` locator meant it could never match, so two "not shown" checks (`toHaveCount(0)`) passed for the wrong reason. An absence check must use a locator that has been shown to match when the element is present.
- **Bug tests must fail fast.** A retrying `expect` on a bug waits out the full timeout on every run. Wait for the settled outcome (for example `locator.or()`), then make one-shot checks. `{ timeout: 0 }` is not a shortcut: in Playwright it means no timeout.
- **Pin tooling versions.** pnpm 12 ignores build settings in `package.json`, rewrites the lockfile, and conflicts with a repo that depends on pnpm itself. Pin pnpm with `packageManager` / Corepack and the same version in CI.

---

# Application (original README)

## Getting Started

This is a NextJS proof of concept application developed for the JamLoop UI challenge.

- This project uses eslint to enforce unidirectional import rules, and file naming conventions.
- Material UI has been used as a component library. MUI has an extensive list of components and it's component interface lends itself really well to creating design systems. Are there better choices for NextJS? Potentially, but that's out of scope for this POC.
- Hook forms has been used for client-side form validation.
- Zod has been used to define entities and for server-side validation as well as a resolver for hook forms.
- Prettier and eslint is used for formatting and linting. 
- Project structure follows a derivative of Bulletproof React.

### Developing
First, run the development server:

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.
You can log in by using these two hard-coded customer accounts:

- 1@test.com/Test123
- 2@test.com/Test123

### Building
To run a production optimized build:

```bash
pnpm build
```

You can serve the production build locally by calling:

```bash
pnpm start
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Production-ready checklist

- Set up Storybook.
- Set up Husky and Commitizen to enforce commit message and code linting, formatting is done prior to commiting changes remotely.
- Set up import order eslint plugin to format and order imports (cleaner, feels nice).
- Improve documentation including how to effectively contribute to the repo, project structure, code conventions and standards etc.
  - This could potentially include component templates/scaffolding if necessary.
- Material UI components should be wrapped with project-defined components, this allows for easier customisation of consumption patterns as well as improve the ability to refactor in the future.
- Integrate with a real backend, instead of mocks. 
- Look at using a middleware for optimistic page permission evaluation. Right not it's all done server side, but some of that can be pushed to the client.
- Image optimization for static images to improve page load performance.
- Create clear and re-usable patterns for interacting with Forms and Server Actions/Client API calls.
- Create clear pattern for page metadata, including implementation of breadcrumbs.
- Set up testing, E2E using Cypress or Playwright, unit testing for component library/highly reusable items using React Testing Library and Vitest or Jest.
- Set up environment configuration.
