# JamLoop SDET Challenge — E2E Test Suite

End-to-end tests for the JamLoop campaign-management app, built with **Playwright + TypeScript** using the Page Object Model.

**Highlights**
- **51 tests** across 9 specs covering authentication, access control, campaign CRUD, validation, geography, navigation, and page rendering.
- **Per-customer authentication** via saved storage states — tests start already logged in, with no repeated UI login.
- **Seeded, reproducible random data** so every run exercises different valid inputs while staying replayable.
- **`@bug` convention** — 15 tests assert the *correct* behavior and fail by design against the 11 documented defects in [`FINDINGS.md`](./FINDINGS.md); they are excluded from the "green" CI run.

---

## Setup and running the tests

Make sure node and pnpm are installed.

```bash
$ node -v
v26.14.0

$ pnpm -v
12.26.0
```

Get the source code locally

```bash
$ mkdir TEST.DIR
$ cd TEST.DIR/

$ git clone https://github.com/elenanenashev/jamloop-challenge.git

$ cd jamloop-challenge/

```

> **pnpm version:**  the repo pins pnpm `9.15.4` via packageManager. A small `pnpm-workspace.yaml` with `packages: ["."]` and `allowBuilds: { sharp: true }` is committed so that `pnpm install` and the dev server also work on newer pnpm (10+) — without it, pnpm 10+ fails to start the dev server with packages field missing or empty. No extra steps needed: `pnpm install` works as-is on both versions.

**Test credentials:** the suite uses the app's seeded demo users and runs with no setup. To point it at different accounts, copy .env.example to .env and edit the values there — .env is git-ignored; .env.example is committed as a reference. These are public demo accounts, so the fallbacks are the real values; with genuine credentials I'd drop the fallbacks and ship only placeholders in `.env.example`.
```bash
cp .env.example .env   # optional — only to override the default test users
```

```bash
# 1. Install dependencies
pnpm install

# 2. Install Playwright browsers (first run only)
pnpm exec playwright install

# 3. Run the passing suite (what CI runs — excludes @bug tests)
pnpm exec playwright test --grep-invert @bug

# 4. Run everything, including the failing @bug tests
pnpm exec playwright test

# 5. Run only the @bug tests (to watch the documented defects fail)
pnpm exec playwright test --grep @bug

# 6. Run tests in headed mode
pnpm exec playwright test --grep-invert @bug --headed

# View the HTML report
pnpm exec playwright show-report
```

No separate server step is required: Playwright's `webServer` starts `pnpm dev` automatically and tears it down afterward. Each run gets a fresh in-memory database.


**Reproducing a specific data set:** random inputs are derived from a seed printed at the start of each run. Re-run with `TEST_SEED=<value>` to replay the exact same data.

```bash
TEST_SEED=1234567890 pnpm exec playwright test
```

---

## Project structure

```
tests/
├── specs/              # Feature specs (auth, access-control, create, edit,
│                       #   validation, geography, navigation, page-rendering)
├── pages/              # Page objects (login, home, site-header,
│                       #   campaign-form, campaigns-list)
├── fixtures/           # Custom test fixtures (per-customer auth, users)
├── data/               # Seeded factory (campaign.factory) + PRNG (random)
├── support/            # Shared helpers (campaign creation)
├── setup/              # Auth setup project (saves storage states)
└── .auth/              # Saved storage states (git-ignored)
playwright.config.ts    # webServer, projects, trace/report config
```

---

## Test design

### Architecture & data
- **Page Object Model.** Locators and page interactions live in `tests/pages/`; specs read as user intent, not CSS selectors. MUI's complex widgets (segmented date pickers, out-of-form multi-select popups) are encapsulated in `campaign-form.page.ts` helpers.
- **Fixtures for authentication.** A setup project logs in each test customer once and saves their storage state to `tests/.auth/`. Specs declare which customer they need and start already authenticated — faster and less flaky than logging in through the UI every time.
- **Seeded random data.** `tests/data/campaign.factory.ts` builds valid campaigns from a seeded PRNG (`tests/data/random.ts`, mulberry32). Options (devices, publishers, ages) are imported from the app's own enums so the data stays in sync with the source. Every run varies the inputs; the printed seed makes any run replayable.
- **Unique names.** The mock DB is shared across workers with no reset endpoint, so each created campaign uses a unique `E2E <timestamp>-<random>` name to keep parallel tests isolated.

### Reliability & conventions
- **`@bug` tests assert correct behavior.** Rather than `test.fail()` or `test.skip()`, `@bug` tests assert what *should* happen and fail visibly, each annotated with its `FINDINGS.md` ID. This keeps the defects on the radar and turns each one into a ready-made regression test: when the bug is fixed, the test goes green and the tag is removed. CI runs `--grep-invert @bug` so the pipeline stays green while the bugs are tracked.
- **Fail fast on known bugs.** `@bug` tests settle the UI once, then make a single assertion — they don't retry toward a state the app never reaches, so they fail quickly instead of timing out.
- **Scoped locators.** List-row and error lookups are scoped to `<main>` / the relevant row to avoid matching the header's duplicate controls (e.g. two "Sign In" buttons).
- **Traces on failure.** `trace: 'retain-on-failure'` captures a full trace for any failing test; the HTML report opens automatically on failure locally and never in CI.

---

## Decisions and assumptions

The brief left several requirements intentionally ambiguous. Where behavior wasn't specified, I tested against the most defensible interpretation and recorded the open questions in [`FINDINGS.md`](./FINDINGS.md):

- **Budget must be a positive number.** Tests treat non-numeric, zero, and negative budgets as invalid (the app accepts them — F-03).
- **Dates cannot start in the past**, and end must be on or after start. I flagged the same-day case where the rule and the error message disagree (F-03 item 7).
- **ZIP accepts US 5-digit and ZIP+4.** Tests assert the standard formats; the app's regex is malformed (F-03).
- **A customer may only see their own campaigns.** Access-control tests assert isolation by both list and direct URL (F-01, F-10).

**Deliberately not automated (documented instead):**
- **Password-reset email flow** (F-09) — requires reading an inbox / mail-catcher not provided by the app.
- **Same-day start/end date** (F-03 item 7) — reliably testing it needs a controlled clock (`page.clock`) because the defect depends on sub-second default timestamps; left as a documented finding rather than a flaky test.
- **Visual/UTC date-rendering mismatch** (F-07) — timezone-dependent; verified manually and documented.
- **Multi-country free-text geography** (F-03 item 5) — depends on an unanswered product question (one country or several).
- **Test-data cleanup** (F-04) — not needed against the in-memory server, which resets per run; noted for a persistent backend.

---

## Answers to the challenge questions

### a) How to set up and run the tests
See **Setup and running the tests** above.

### b) Why I chose these workflows
I prioritized the highest-value, highest-risk paths for an ad-buying platform:
- **Authentication** — the front door; broken login blocks everything.
- **Access control** — a customer seeing or editing another customer's campaigns is the most damaging failure for a multi-tenant SaaS (and it's real — F-01, F-10).
- **Create & edit campaign** — the core business workflow; editing is where data is silently corrupted (F-02).
- **Validation** — campaigns drive real spend, so budget, dates, and geography must be trustworthy.
- **Navigation & page rendering** — fast smoke coverage that key pages load and primary links work.

For create/edit I used realistic, varied data (including a state abbreviation (VA) and Washington, DC) rather than one hard-coded campaign, so each run probes a different valid combination.

### c) What I'd test with more time
- **Full cross-field matrix:** every device/publisher/age/gender combination, and the max-selection case (all options selected).
- **Password-reset and session-expiry flows** once a mail-catcher and a controllable clock are available.
- **Boundary/fuzz testing** on field lengths and special characters (the app enforces no max length — F-04 open question).
- **API-level tests** against the Server Actions for faster, more granular validation coverage.
- **Visual regression** on the form and list, and an **accessibility audit** beyond page-load Lighthouse (focus order, error announcements — F-05).
- **Performance** of the campaigns list with hundreds/thousands of rows (pagination, sorting, search).

### d) How I'd organize hundreds of tests
- **By feature area** under `tests/specs/` (the current structure scales directly), with shared behavior in page objects and fixtures.
- **Tags** for cross-cutting selection: `@smoke`, `@regression`, `@bug`, `@slow`, plus area tags — so any slice can be run on demand.
- **Sharding** across CI machines (`--shard=x/y`) to keep wall-clock time flat as the suite grows.
- **Fixtures and factories** (already in place) to keep setup DRY; a seed/reset API would replace slow UI setup for preconditions.
- **A living `FINDINGS.md` ↔ test link:** every `@bug` test cites its finding ID, so coverage and known defects stay traceable.

### e) How I'd integrate this into CI/CD
- **On every PR:** run `--grep-invert @bug` (the suite that should be green) with sharding; publish the HTML report and traces as artifacts.
- **Gate merges** on the green suite; run `@bug` tests in a separate non-blocking job so fixes are detected automatically (a bug test flipping to pass is the signal to close the finding and drop the tag).
- **Nightly:** full suite across browsers (Chromium/Firefox/WebKit) plus `@slow`/visual jobs.
- **Fail-fast feedback:** `retries` in CI only, traces `retain-on-failure`, and the report uploaded on failure.
- **Environment:** run against a dedicated test deployment with a seed/reset endpoint so data is deterministic and isolated per run.

---

## Lessons learned

The biggest lesson came from a locator bug in my own suite: a row lookup built with `filter({ has })` rooted its inner locator at the page instead of the table, so it silently matched nothing. Seven tests failed — but two *absence* checks (`toHaveCount(0)`) passed **vacuously**, for the wrong reason. It was a sharp reminder that a green assertion isn't proof of correct behavior: negative assertions especially need a positive control, and locators should be verified to match the thing they claim to, not just "not fail."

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