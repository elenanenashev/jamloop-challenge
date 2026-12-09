# Quality Findings

These findings come from exploratory testing and source code review on Dec 7–8, 2026 (Chrome, macOS, `America/New_York` timezone). Test logins: `1@test.com` / `Test123` and `2@test.com` / `Test123`.

* **Key findings (F-01 to F-05):** Core observations spanning the brief's categories — functional, edge cases, accessibility, and testability / areas hard to automate — plus the most serious security issue.
* **Other observations (F-06 to F-11):** Additional security and usability bugs found during exploration.
* **Open questions & UX recommendations:** Product decisions needed before behavior can be tested, plus non-defect UX improvements.
* **Test coverage:** Automated tests covering open bugs are tagged `@bug` and fail by design until fixed.

> Findings are numbered in the order they were discovered. The summary table and the sections below are ordered by ID; severity is shown in its own column.

| ID   | Title                                                                  | Category                       | Severity | Covering test                                   |
| ---- | ---------------------------------------------------------------------- | ------------------------------ | -------- | ----------------------------------------------- |
| F-01 | A customer can open another customer's campaign by URL                 | Security (access control)      | High     | `access-control.spec.ts` (`@bug`)               |
| F-02 | Editing a campaign corrupts its data (dates swapped, devices dropped)  | Functional                     | High     | `edit-campaign.spec.ts` (2 × `@bug`)            |
| F-03 | Campaign form validation accepts invalid input and rejects valid input | Edge cases                     | Medium   | `campaign-validation.spec.ts` (5 × `@bug`)      |
| F-04 | Testability and automation challenges                                  | Testability / hard to automate | Medium   | None yet                                        |
| F-05 | Keyboard and screen-reader barriers                                    | Accessibility                  | Medium   | `campaign-validation.spec.ts` (`@bug`, issue 2) |
| F-06 | Login can submit credentials in the URL as plain text                  | Security                       | Medium   | `auth.spec.ts` (`@bug`)                         |
| F-07 | Dates shown in UTC on the list but local time on the form              | Usability                      | Medium   | None yet                                        |
| F-08 | Password check is case-insensitive                                     | Security                       | Medium   | `auth.spec.ts` (`@bug`)                         |
| F-09 | Navigation dead ends                                                   | Usability                      | Low      | `navigation.spec.ts` (2 × `@bug`)               |
| F-10 | Unsigned session cookie lets a user impersonate another customer       | Security (authentication)      | High     | `access-control.spec.ts` (`@bug`)               |
| F-11 | The create campaign page is reachable when logged out                  | Security                       | Low      | `navigation.spec.ts` (`@bug`)                   |

---

## Key findings

### F-01: A customer can open another customer's campaign by URL

- **Category:** Security (access control)
- **Severity:** High
- **Covering test:** `tests/specs/access-control.spec.ts` › "customer 2 cannot open customer 1's campaign by URL" (`@bug`). The same file verifies that the list filters campaigns properly (passes).

**Description**
Any logged-in customer can view another customer's campaign details by entering its ID in the URL, exposing confidential budget, schedule, and targeting data. *(Note: Saving changes appears to fail silently because `updateCampaign()` checks ownership, though the UI still redirects as if it succeeded.)*

**Steps to reproduce**
1. Log in as `2@test.com` (the campaigns list shows only Campaign Three and Campaign Four).
2. Navigate directly to `/customer/campaigns/1`.

**Expected:** A `404` or "Access Denied" page.

**Actual:** The edit form opens with customer 1's Campaign One, displaying its budget, dates, publishers, devices, demographics, and geography.

**Root cause:** `getCampaignById()` in `src/lib/mock-db.ts` ignores its `_userId` parameter and looks up campaigns by ID alone.

**Related:** F-10. Because the server trusts an unsigned session cookie, fixing the ownership check alone is not enough—both must be fixed.

---

### F-02: Editing a campaign corrupts its data (dates swapped, devices dropped)

- **Category:** Functional
- **Severity:** High
- **Covering test:** `tests/specs/edit-campaign.spec.ts` › "saving without changes keeps start before end" and "adding a device persists it" (both `@bug`)

**Description**
Saving an edited campaign swaps its start and end dates and discards any changes to Devices. Because the app redirects with no error, the user is unaware their campaign was corrupted—and once the dates are swapped, the campaign can never be saved validly again.

**Steps to reproduce**
1. Log in as `1@test.com`.
2. Open Campaign One (`start = today`, `end = today + 12 days`; `Devices: Web Browser`).
3. Add **CTV** to Devices and click **Save Campaign**.

**Expected:** Every edited value saves as entered.

**Actual:**
- The app redirects to the list as if the save succeeded.
- The list shows Start Date and End Date swapped (end date is now before start date), and Devices remains "Web Browser".
- Reopening the campaign and saving again fails with `"End date must be on or after start date."`
- Fixing the dates and saving swaps them again. Saving with zero changes also swaps the dates (seen on Campaign Five).

**Root cause:** `updateCampaign()` in `src/lib/mock-db.ts` assigns `startDate` from `campaign.endDate`, `endDate` from `campaign.startDate`, and always overwrites `devices` with `existing.devices`.

---

### F-03: Campaign form validation accepts invalid input and rejects valid input

- **Category:** Edge cases
- **Severity:** Medium
- **Covering test:** `tests/specs/campaign-validation.spec.ts` › budget `"abc"`, `"-100"`, and `"0"` are rejected; "a ZIP+4 code is accepted"; "a start date in the past is rejected" (all five `@bug`). Item 7 is documented only (see F-04).

**Description**
Validation on budget, dates, and geography is too loose in some places and too strict in others. Rejected fields display a generic `"Invalid"` message without explaining the expected format.

**Steps to reproduce** *(create/edit form, logged in as `1@test.com`, all other fields valid)*
1. **Non-numeric, negative, or zero budgets:** Entering `abc`, `-100`, or `0` saves the campaign and displays `"$ abc USD"`, `"$ -100 USD"`, or `"$ 0 USD"` upon reopening.
2. **Mismatched geography:** Entering Country `Bulgaria`, City `Sofia`, State `N/A`, and Zip `80134` (a Colorado ZIP) is accepted; Country `USA`, State `PA`, and Zip `00623` (a Puerto Rico ZIP) is also accepted.
3. **Valid US ZIP+4:** Entering `80134-1234` is rejected with `"Invalid"`.
4. **International postal code:** Entering Country `Bulgaria` with Sofia's valid postal code `1000` is rejected with `"Invalid"`.
5. **Multiple countries in free text:** Entering `United States, Canada` in Country saves on edit while keeping a single State, City, and ZIP.
6. **Past dates typed manually:** Typing Start Date `01/01/2020` and End Date `01/31/2020` creates the campaign (`2020-01-01` / `2020-01-31` in the list) despite past dates being disabled in the calendar popup.
7. **Same-day start and end dates:** Setting Start Date and End Date to the same calendar day fails with `"End date must be on or after start date."`

**Expected:**
- Budget accepts only numbers greater than `0`.
- Standard US 5-digit and ZIP+4 (`12345-6789`) formats are accepted.
- Past start dates are rejected by schema validation, not just greyed out in the calendar UI.
- The same-day validation rule and its error message match (`>=` compared by calendar day, or update the message to `"after"`).
- Country is selected from a controlled list (or locked to `"United States"` if US-only), with State and postal codes validated against it.
- Validation errors clearly state the expected format.

**Actual:** As described in the steps; invalid Budget and Zip fields show only `"Invalid"`.

**Root cause:**
- **Budget (`src/types/campaign.ts`):** Uses an unanchored regex `/[0-9]*/`, which matches any string.
- **ZIP (`src/types/target-geography.ts`):** Regex expects a dash followed by 3 digits instead of 4, with no custom error message.
- **Country:** Defined as unrestricted free text (`V.string("Country")`).
- **Dates (`src/types/campaign.ts`, `base-campaign-form.tsx`, `form-date-picker-field.tsx`):** `disablePast` only affects the calendar popup, and MUI's `onError` is not wired into react-hook-form. For same-day dates, the schema checks `endDate > startDate` on full timestamps, and the two fields initialize a moment apart (`dayjs()` vs `dayjs().add(1, "day")`).

---

### F-04: Testability and automation challenges

- **Category:** Testability / areas where automation is difficult
- **Severity:** Medium
- **Covering test:** None yet

**Description**
The application provides few reliable hooks for automated UI tests, requiring custom workarounds across the test suite:
- **No hydration/readiness signal:** Buttons like **Sign In** and **Log Out** ignore clicks or submit natively before React hydrates, forcing tests to wait for network idle.
- **No `role="alert"` on errors:** Form errors render as plain MUI `FormHelperText`, forcing tests and screen readers to locate errors by text.
- **Missing test IDs:** Key controls lack unique roles or labels (e.g., two `"Sign In"` buttons exist on `/login` when logged out).
- **Per-page route protection:** There is no middleware; routes only redirect if they call `assertSession()` (`src/utils/auth.ts`), leaving pages without data calls exposed (see F-11).
- **Complex MUI widgets:** Segmented date pickers and out-of-form multi-select popups require custom page-object helpers.
- **Shared global mock DB without reset:** One in-memory store is shared across workers with no reset endpoint, forcing tests to generate unique campaign names (`E2E ...`) and restart the server between runs.
- **Time-dependent dates & clock sensitivity:** Seeded dates are relative to "now" and displayed in UTC on the list (F-07), and same-day validation depends on sub-second default timestamps (F-03 item 7). A deterministic same-day test needs a controlled clock (e.g., Playwright's `page.clock`).
- **No API for test setup or cleanup:** All data mutations use Next.js Server Actions, forcing slow UI setup for every precondition. With a persistent backend, test data would also need cleanup or isolation; the `E2E ` name prefix already marks test records, but there is no API, reset endpoint, or delete feature to remove them (today the in-memory server, restarted per run, avoids the problem).

**Steps to reproduce (automation friction points)**
1. Click **Sign In** immediately on load: before hydration, the click is lost or triggers a GET submit.
2. Query validation errors via `getByRole('alert')`: zero elements match.
3. Query the login submit button via `getByRole('button', { name: 'Sign In' })`: matches both the header and form buttons.
4. Use Playwright's standard `.fill()` or `.selectOption()` on MUI date pickers or multi-selects: fails.
5. Reset mock data between tests via API: no endpoint exists.

**Expected:** Stable test IDs or unique accessible roles, `role="alert"` on error messages, centralized route middleware, and a test-only reset/seed endpoint.

**Actual:** Tests rely on network-idle waits, scoped locators (`<main>`), custom MUI helpers, UI-driven data setup, and runtime date math.

**Root cause:** UI component wrappers and mock data layer (`src/components/ui/form/`, `src/lib/mock-db.ts`, `src/utils/auth.ts`).

---

### F-05: Keyboard and screen-reader barriers: double tab stops, focus not moved to errors

- **Category:** Accessibility
- **Severity:** Medium
- **Covering test:** Issue 2: `tests/specs/campaign-validation.spec.ts` › "submitting an empty form moves focus to the first invalid field" (`@bug`). Issue 1 is verified manually.

**Description**
Two keyboard and screen-reader issues hinder accessibility, even though a Lighthouse 13.5.0 audit scored 100 on page load (it cannot detect either issue — issue 2 only occurs after a form submit, which a page-load audit never performs):
1. **Double tab stops:** Several navigation buttons are wrapped inside `<Link>` tags, forcing keyboard users to press `Tab` twice per control and confusing screen readers.
2. **No focus management or error announcements on submit:** Submitting an invalid form leaves focus at the bottom of the page on the submit button without announcing errors.

#### Issue 1: Buttons wrapped in links create double tab stops
**Steps to reproduce**
1. Open `/customer/campaigns`, click an empty area, and press `Tab` repeatedly.

**Expected:** Each navigation control takes one `Tab` stop.

**Actual:** **Campaigns** (header) and **Create Campaign** each require two `Tab` presses (landing on `<a>`, then `<button>`).

**Root cause:** `<Link><Button/></Link>` nests an interactive button inside an anchor in `src/components/layout/header/page-header-menu.tsx`, `src/app/customer/campaigns/page.tsx`, and `src/app/page.tsx`. Fix with `<Button component={Link} href=...>`.

#### Issue 2: Focus does not move to the first error, and errors are not announced
**Steps to reproduce**
1. Open `/customer/campaigns/create`, leave all fields empty, and click **Create Campaign**.
2. Type a letter on the keyboard.

**Expected:** Focus moves and scrolls to the first invalid field (**Name**), and screen readers announce the errors.

**Actual:** Focus remains on **Create Campaign** at the bottom of the page, typing does nothing, and nothing is announced (`role="alert"` / `aria-live` are absent).

**Root cause:** MUI wrappers in `src/components/ui/form/controls/` spread `field.ref` onto the outer wrapper instead of passing `inputRef` to the underlying `<input>`, breaking react-hook-form's `shouldFocusError`.

---

## Other observations

### F-06: Login can submit credentials in the URL as plain text

- **Category:** Security
- **Severity:** Medium
- **Covering test:** `tests/specs/auth.spec.ts` › "login never puts credentials in the URL" (`@bug`, JavaScript disabled)

**Description**
If JavaScript is disabled or slow to hydrate, submitting the login form triggers a native HTTP `GET` request that puts the user's email and password in the URL query string, browser history, and server logs.

**Steps to reproduce**
1. Open `/login`.
2. In Chrome DevTools, run **Disable JavaScript** (`Cmd+Shift+P`).
3. Enter `1@test.com` / `Test123` and click **Sign In**.

**Expected:** Credentials are sent via `POST` (or bound directly to a Server Action) and never appear in the URL.

**Actual:** The browser navigates to `/login?username=1%40test.com&password=Test123` in plain text.

**Root cause:** `FormContainer` in `src/features/auth/components/login/login-form.tsx` renders a `<form>` without `method="post"` or `action`, while its inputs include `name` attributes.

---

### F-07: Dates shown in UTC on the list but local time on the form

- **Category:** Usability
- **Severity:** Medium
- **Covering test:** None yet

**Description**
Campaign dates on the campaigns list are formatted in UTC, while the edit form displays them in the user's local timezone. In timezones behind UTC, evening users see dates shifted forward by one day on the list compared to the edit form.

**Steps to reproduce**
1. In a timezone behind UTC (e.g., `America/New_York`), log in as `1@test.com` around 10:00 PM local time.
2. Compare a campaign's dates on `/customer/campaigns` with its edit form.

**Expected:** Both screens display matching dates in the user's local timezone.

**Actual:** The list displayed `2026-12-08` / `2026-12-20`, while the edit form for the exact same campaign displayed `12/07/2026` / `12/19/2026`.

**Root cause:** `src/app/customer/campaigns/page.tsx` formats dates using `date.toISOString().slice(0, 10)`, which converts to UTC before slicing.

---

### F-08: Password check is case-insensitive

- **Category:** Security
- **Severity:** Medium
- **Covering test:** `tests/specs/auth.spec.ts` › "password check is case-sensitive" (`@bug`)

**Description**
Login accepts passwords regardless of upper- or lower-case letters, significantly reducing password entropy and making accounts easier to brute-force.

**Steps to reproduce**
1. Open `/login`.
2. Enter `1@test.com` and lowercase `test123` (stored password is `Test123`), then click **Sign In**.

**Expected:** Login fails with `"Username or password is incorrect."`

**Actual:** Login succeeds and redirects to `/customer/campaigns`.

**Root cause:** `login()` in `src/lib/mock-auth-service.ts` calls `.toLowerCase()` on both the stored password and the submitted password before comparing them.

---

### F-09: Navigation dead ends

- **Category:** Usability
- **Severity:** Low
- **Covering test:** `tests/specs/navigation.spec.ts` › "I forgot my password leads to a password reset page" and "logged in: home Create a campaign opens the create form" (both `@bug`)

**Description**
Two primary navigation links fail to take users to their expected destinations:
1. **"I forgot my password"** on `/login` is an empty link (`href=""`) that keeps the user on `/login`.
2. **"Create a campaign"** on the home page (`/`) links to `/customer/campaigns` instead of `/customer/campaigns/create`, and logging in from that link does not return the user to the create form.

**Steps to reproduce**
1. On `/login`, click **I forgot my password**.
2. Log in, go to `/`, and click **Create a campaign**.

**Expected:**
- **I forgot my password** opens a password-reset flow (or is hidden until implemented).
- **Create a campaign** opens `/customer/campaigns/create` (and preserves that destination through login).

**Actual:**
- Step 1 reloads `/login` with no feedback.
- Step 2 lands on `/customer/campaigns` instead of the create form.

**Root cause:** `<Link href={""}>` in `src/features/auth/components/login/login-form.tsx` and `<Link href="/customer/campaigns">` in `src/app/page.tsx`.

---

### F-10: Unsigned session cookie lets a user impersonate another customer

- **Category:** Security (authentication)
- **Severity:** High
- **Covering test:** `tests/specs/access-control.spec.ts` › "a tampered session id is not honored" (`@bug`)

**Description**
The `SESSION_TOKEN` cookie stores plain URL-encoded JSON (`{"expires":"...","id":"1","roles":["customer"],...}`) without a cryptographic signature, and the server never checks `expires`. Editing `id` in DevTools grants full access to another customer's account. This is the authentication-level counterpart of F-01: F-01 is a missing ownership check on one page; F-10 means the server can't trust the identity it checks against at all. Fixing one does not fix the other.

**Steps to reproduce**
1. Log in as `1@test.com` (list shows Campaign One, Two, and Five).
2. In Chrome DevTools (**Application › Cookies**), edit `SESSION_TOKEN` and change `%22id%22%3A%221%22` to `%22id%22%3A%222%22`.
3. Reload `/customer/campaigns`.

**Expected:** Tampered or unsigned tokens are rejected and the user is redirected to `/login`.

**Actual:** The app loads customer 2's session and displays Campaign Three and Campaign Four.

**Root cause:** `login-action.ts` writes `JSON.stringify(token)` directly to the cookie, and `getSession()` (`src/utils/auth.ts`) trusts `JSON.parse` without signature or expiration verification. (`httpOnly` stops page scripts from reading the cookie but does not stop the user editing it.)

---

### F-11: The create campaign page is reachable when logged out

- **Category:** Security
- **Severity:** Low
- **Covering test:** `tests/specs/navigation.spec.ts` › "the create page redirects to login when logged out" (`@bug`). The same spec confirms the edit page redirects properly (passes).

**Description**
Anonymous users can open `/customer/campaigns/create` because the route has no middleware or session check. Submitting the form fails to create a campaign, but instead of redirecting to `/login`, it displays a generic `"Something went wrong..."` error because the Server Action's `try/catch` swallows Next.js's redirect error.

**Steps to reproduce**
1. Log out (or open a private window) and navigate to `/customer/campaigns/create`.
2. Fill out the form and click **Create Campaign**.

**Expected:**
- Unauthenticated requests to `/customer/*` redirect immediately to `/login`.
- Server Actions re-throw `NEXT_REDIRECT` errors so expired sessions redirect cleanly to `/login`.

**Actual:**
- Step 1 renders the full create campaign form.
- Step 2 stays on the form and displays `"Something went wrong, your campaign couldn't be created right now. Please try again soon."` No campaign is created.

**Root cause:** `src/app/customer/campaigns/create/page.tsx` and `src/app/customer/layout.tsx` do not call `assertSession()`, and `create-campaign-action.ts` catches `NEXT_REDIRECT` inside a broad `try/catch` (the same pattern exists in `update-campaign-action.ts`).

---

## Open questions (requirements to clarify)

### Form fields & validation
* **Name:** What are the min/max lengths and allowed characters? Leading/trailing spaces are trimmed (`V.string`), and whitespace-only names are rejected as empty. **May two campaigns share a name?** Confirmed yes — two campaigns both named "Dup Test" were created and both saved. The list identifies campaigns only by name, so duplicates are hard to tell apart.
* **Budget:** Should budget allow decimals (`200.56`) or whole numbers only? Are currency formats (`$200`, `1,000`) allowed? Is it a daily or total budget, and what is the maximum? *(Currently any string is accepted — F-03; tests assume `> 0`.)*
* **Field lengths:** No maximum length is enforced on any text field (Name, Country, State, City) or on Budget — `V.string()` in `src/utils/validation.ts` has no `.max()`, and the inputs set no `maxLength`, so arbitrarily long values are accepted. What are the intended limits (storage, display, abuse)?
* **Dates:** Can a campaign start today? Should same-day start/end dates be allowed (see F-03 item 7 — the message and rule disagree)? Should already-started campaigns remain editable? *(Currently `disablePast` is UI-only.)*

### Geography
* **Country:** Is targeting US-only or international? Which forms are accepted? Today `USA`, `United States`, and even `United States, Canada` are all accepted (confirmed), so the same country can be stored many ways. One country, or several?
* **State:** A code or a full name (`VA` / `Va` / `Virginia`)? A controlled list or free text? `N/A` for places without states? *(Currently any non-empty text is accepted.)*
* **City / ZIP:** What are the min/max length and allowed characters for City? Is ZIP US-only (5-digit and ZIP+4) or should per-country postal formats be accepted? *(Currently only `12345` or the malformed `12345-123` passes — F-03.)*

### Targeting & defaults
* **Gender:** Gender is single-select (Male / Female / Any) while Ages, Devices, and Publishers are multi-select — consistent since "Any" covers both. Does `"Any"` include viewers of unknown gender (which affects reach)?
* **Form defaults:** Should Gender default to `"Any"` and dates default to today/tomorrow (current behavior), or require explicit selection?

### Navigation, list & session
* **Campaign list:** The default sort is insertion order — what should it be? What pagination, search, or sorting rules apply at scale?
* **Logged-in logo destination:** Should clicking the JamLoop logo while logged in go to `/customer/campaigns` instead of the marketing home page (`/`)?
* **Session timeout:** Is a fixed 24-hour session (`dayjs().add(1, "day")`) with no inactivity timeout acceptable for an ad-buying platform? *(Related: `expires` is never checked server-side; see F-10.)*

---

## Recommendations (UX)

### Form clarity & validation
* **Indicate required fields:** Add an `"All fields are required"` note or asterisks above the form.
* **Provide format examples & clear errors:** Use placeholders (e.g., `5000.00`, `12345 or 12345-6789`) and field-specific messages (`"Select at least one device."`) instead of generic `"Invalid"` or grammatically awkward `"Devices is required."` text.
* **Keep Submit enabled & focus first error:** Avoid disabling the submit button; validate on submit and fix `inputRef` forwarding so focus moves to the first invalid field (F-05).
* **Constrain inputs:** Enforce `maxLength` on text fields, use a numeric/currency input for Budget with defined min/max/decimals, set `minDate` on End Date to match Start Date, and use dropdowns for Country/State if US-only.
* **Confirm before applying defaults:** Avoid defaulting Gender to `"Any"` and Start Date to today silently, as both affect spend immediately.

### Navigation & dashboard
* **Add post-save feedback & Cancel buttons:** Display a confirmation toast/banner after Create/Save (which also prevents silent failures like F-02) and add a **Cancel** button to return to the list.
* **Improve list scannability:** Show a distinguishing column (ID or created date), warn on duplicate names, and add search, sorting, and pagination.
* **Fix logged-in navigation & identity:** Display the logged-in user's name (`firstName`/`lastName` from the session token) in the header, route the logo to `/customer/campaigns` when signed in, and return users to their intended page after login (F-09).
* **Format dates by locale:** Respect the user's locale instead of hardcoding `MM/DD/YYYY`.
