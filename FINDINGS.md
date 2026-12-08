# Quality Findings

These findings come from exploratory testing of the app and from reading its source code. Each finding names the automated test that covers it, if there is one. Tests that cover open bugs are tagged `@bug` and fail until the bug is fixed.

The brief asks for 3-5 findings; the five Key findings cover the requested categories, and a few additional observations follow.

All findings were confirmed manually in the running app on Dec 7, 2026 (Chrome, macOS, America/New_York timezone). Test logins: `1@test.com` / `Test123` and `2@test.com` / `Test123`.

| ID   | Title                                                                  | Category                         | Severity | Covering test                                                         | Section |
| ---- | ---------------------------------------------------------------------- | -------------------------------- | -------- | --------------------------------------------------------------------- | ------- |
| F-01 | A customer can open another customer's campaign by URL                 | Security (access control)        | High     | None yet                                                              | Key     |
| F-02 | Editing a campaign corrupts its data (dates swapped, devices dropped)  | Functional                       | High     | None yet                                                              | Key     |
| F-03 | Campaign form validation accepts invalid input and rejects valid input | Edge cases                       | Medium   | None yet                                                              | Key     |
| F-04 | Testability and automation challenges                                  | Testability / hard to automate   | Medium   | None yet                                                              | Key     |
| F-05 | Buttons wrapped in links create double tab stops                       | Accessibility                    | Low      | None yet                                                              | Key     |
| F-06 | Login can submit credentials in the URL as plain text                  | Security                         | Medium   | None yet                                                              | Other   |
| F-07 | Dates shown in UTC on the list but local time on the form              | Usability                        | Medium   | None yet                                                              | Other   |
| F-08 | Password check is case-insensitive                                     | Security                         | Medium   | `tests/specs/auth.spec.ts` › "password check is case-sensitive" (`@bug`) | Other   |

---

## Key findings

### F-01: A customer can open another customer's campaign by URL

- **Category:** Security (access control)
- **Severity:** High
- **Covering test:** None yet

**Description**
Any logged-in customer can open any campaign's edit page by typing its ID into the URL, including campaigns that belong to another customer. The page shows all of that campaign's details.

**Steps to reproduce**
1. Log in as `2@test.com`. The campaigns list shows only Campaign Three and Campaign Four.
2. Go to `/customer/campaigns/1`.

**Expected:** A 404 or "access denied" page.

**Actual:** The edit form opens with customer 1's Campaign One, showing its budget, dates, publishers, devices, demographics and geography.

**Root cause:** `getCampaignById()` in `src/lib/mock-db.ts` ignores its `_userId` parameter and looks the campaign up by ID alone.

**Note:** `updateCampaign()` does check the owner. So if customer 2 saves the form, the change is probably dropped without an error while the app still redirects as if it succeeded. This is not confirmed yet.

---

### F-02: Editing a campaign corrupts its data (dates swapped, devices dropped)

- **Category:** Functional
- **Severity:** High
- **Covering test:** None yet

**Description**
Saving an edited campaign swaps its start and end dates and throws away any change to Devices. The app reports success, so the user isn't told anything went wrong. After the dates are swapped, the campaign can never be saved correctly.

**Steps to reproduce**
1. Log in as `1@test.com`.
2. Open Campaign One (start = today, end = today + 12 days; Devices: Web Browser).
3. Add CTV to Devices.
4. Click **Save Campaign**.

**Expected:** Every edited value is saved as entered.

**Actual:**
- The app redirects back to the list as if the save worked, with no error.
- The list shows the start and end dates swapped (the end date is now before the start date), and Devices is still "Web Browser".
- Opening the campaign and saving again fails with "End date must be on or after start date."
- If the user fixes the dates and saves, they are swapped again, so an edited campaign can never be saved correctly.
- Saving with no changes at all also swaps the dates (seen on Campaign Five).

**Root cause:** `updateCampaign()` in `src/lib/mock-db.ts` sets `startDate` from `campaign.endDate` and `endDate` from `campaign.startDate`, and always keeps `existing.devices`.

---

### F-03: Campaign form validation accepts invalid input and rejects valid input

- **Category:** Edge cases
- **Severity:** Medium
- **Covering test:** None yet

**Description**
The budget and geography fields are checked too loosely in some places and too strictly in others. When a value is rejected, the error just says "Invalid" and doesn't explain the expected format.

**Steps to reproduce** (create form, logged in as `1@test.com`, all other fields valid)
1. Budget `abc`: the campaign is created, and opening it again shows "$ abc USD".
2. Country `Bulgaria`, City `Sofia`, State `N/A`, Zip `80134` (a Colorado ZIP code): accepted. Nothing checks that the geography fields agree with each other.
3. Zip `80134-1234` (a valid US ZIP+4): rejected with "Invalid".
4. Zip `1000` (Sofia's real postal code) with Country `Bulgaria`: rejected with "Invalid".

**Expected:**
- Budget must be a positive number.
- ZIP+4 codes are accepted.
- Country and postal code rules are consistent: either targeting is US-only with a fixed or selected country, or each country has its own postal code format.
- Error messages state the expected format.

**Actual:** As described in the steps. The Budget and Zip errors say only "Invalid".

**Root cause:**
- `src/types/campaign.ts`: the budget regex `/[0-9]*/` has no anchors, so it matches any string.
- `src/types/target-geography.ts`: the zip regex expects a dash followed by 3 digits instead of 4, and has no custom error message.
- Country is a free-text field.

**Note:** The requirements don't say whether targeting is US-only. The inconsistency is a finding either way; the assumption used for testing is documented in the README.

---

### F-04: Testability and automation challenges

- **Category:** Testability / areas where automation is difficult
- **Severity:** Medium
- **Covering test:** None yet

**Description**
The app gives automated tests few reliable hooks, so tests need workarounds:
- **No readiness signal.** Buttons such as **Sign In** and **Log Out** only work after React has loaded the page (hydration). Tests can't tell when that has happened, so they wait for the network to go quiet.
- **No `role="alert"` on form errors.** Form errors are a plain MUI `FormHelperText`, so tests and screen readers can only find them by their text.
- **No stable test IDs.** Some elements have no unique role or label. For example, when logged out, the header and the login form both show a "Sign In" button.
- **Route protection is per page.** There is no middleware. A customer route redirects to `/login` only because its data call reaches `assertSession()` (`src/utils/auth.ts`). A new page that skips that call would be open to logged-out users, and no single check covers every route.
- **Complex MUI controls.** The MUI date picker uses a segmented input, and MUI multi-selects show their options in a pop-up rendered outside the form. Both need custom page-object helpers.
- **Shared global data.** The mock database is one in-memory store shared by every test worker, with no way to reset or reseed it. Tests can't rely on or change the seeded campaigns, so each test creates its own uniquely named campaigns. Data only resets when the server restarts.
- **Time-dependent dates.** Seeded dates are relative to "now", and the list shows dates in UTC (see F-07). Date checks therefore depend on the time of day and the timezone, so tests must calculate expected dates instead of hard-coding them.
- **No API for test data.** All data changes go through Next.js Server Actions. There is no REST API for setting up test data, so every precondition is built through the UI, which is slower and more brittle.

**Steps to reproduce (what a test author runs into)**
1. Click **Sign In** or **Log Out** as soon as it appears: before hydration the click is lost or does the wrong thing.
2. Look up the login error by role (`getByRole('alert')`): nothing matches.
3. Look up the login form's **Sign In** button by role alone: two buttons match.
4. Look for one place that protects `/customer/*`: there isn't one.
5. Try to pick a date or a multi-select option with a standard `fill` or `selectOption` call: it doesn't work.
6. Try to reset data between tests, or create a campaign without the UI: there's no way to.
7. Hard-code a seeded campaign's date: the check fails depending on the time of day.

**Expected:**
- Test IDs or accessible roles on key controls.
- `role="alert"` on error messages.
- A signal that the page is ready to use.
- A test-only endpoint to reset and reseed data.
- Middleware that protects all customer routes.
- An API for setting up test data.

**Actual:** Tests wait for the network to go quiet, find errors by text, limit searches to `<main>`, use custom helpers for date pickers and multi-selects, create their own data through the UI, and calculate dates at run time.

**Root cause:** Design of the app's UI components and data layer: `src/components/ui/form/`, `src/lib/mock-db.ts`, `src/utils/auth.ts`.

---

### F-05: Buttons wrapped in links create double tab stops

- **Category:** Accessibility
- **Severity:** Low
- **Covering test:** None yet

**Description**
Several controls are a button inside a link. Keyboard users have to press Tab twice to get past each one, and screen readers announce them as a link that contains a button.

**Steps to reproduce**
1. Go to `/customer/campaigns`.
2. Click an empty area of the page.
3. Press Tab repeatedly and watch where focus goes.

**Expected:** Each control is one focusable element.

**Actual:** "Campaigns" (in the header) and "Create Campaign" each take two Tab presses: focus lands on the link, then on the button inside it. "Log Out", which is a plain button, takes one.

**Root cause:** A `<Link><Button/></Link>` pattern, which puts an interactive element inside an `<a>`. It appears in:
- `src/components/layout/header/page-header-menu.tsx` (Campaigns, Sign In)
- `src/app/customer/campaigns/page.tsx` (Create Campaign)
- `src/app/page.tsx` (home page "Create a campaign")

Fix: render the button as the link itself (`<Button component={Link} href=...>`).

**Note:** A Lighthouse 13.5.0 accessibility audit (desktop, create page) scored 100 and did not flag this. It was found by testing with the keyboard, which shows automated scans are not enough on their own.

---

## Other observations

### F-06: Login can submit credentials in the URL as plain text

- **Category:** Security · **Severity:** Medium · **Covering test:** None yet

**Steps to reproduce**
1. Open `/login`.
2. In Chrome DevTools, press Cmd+Shift+P and run "Disable JavaScript".
3. Enter `1@test.com` / `Test123` and click **Sign In**.

**Expected:** Credentials are never sent in a GET request. The form should use `method="post"`, or the Server Action as its form action, so it still works safely without JavaScript.

**Actual:** The browser goes to `/login?username=1%40test.com&password=Test123`. The password appears in the address bar and browser history, and can end up in server and proxy logs and in the Referer header. The same happens if a user clicks **Sign In** before the page has hydrated on a slow network. Without JavaScript, the field labels also overlap the typed values.

**Root cause:** The login form (`src/features/auth/components/login/login-form.tsx`, via `FormContainer`) has no `method` or `action`, and its inputs have `name` attributes, so a native submit sends them in a GET request.

---

### F-07: Dates shown in UTC on the list but local time on the form

- **Category:** Usability · **Severity:** Medium · **Covering test:** None yet

**Steps to reproduce**
1. In a timezone behind UTC (here America/New_York), log in as `1@test.com` late in the evening (around 10 PM).
2. Compare a campaign's dates on the list with the same campaign's edit form.

**Expected:** Both screens show the same dates, in the user's timezone.

**Actual (observed around 10 PM ET):** The list showed `2026-12-08` / `2026-12-20`, while the edit form for the same campaign showed `12/07/2026` / `12/19/2026`. Campaigns that start today show tomorrow's date on the list.

**Root cause:** `src/app/customer/campaigns/page.tsx` formats dates with `date.toISOString().slice(0, 10)`, which gives the UTC date.

---

### F-08: Password check is case-insensitive

- **Category:** Security · **Severity:** Medium
- **Covering test:** `tests/specs/auth.spec.ts` › "password check is case-sensitive" (`@bug`)

**Description**
The login accepts a password typed in any mix of upper and lower case. Passwords should be case-sensitive. Ignoring case makes passwords much easier to guess or brute-force.

**Steps to reproduce**
1. Go to `/login`.
2. Enter username `1@test.com` and password `test123` (the stored password is `Test123`).
3. Click **Sign In**.

**Expected:** Login is rejected with "Username or password is incorrect." Passwords are case-sensitive.

**Actual:** Login succeeds and goes to `/customer/campaigns`.

**Root cause:** `login()` in `src/lib/mock-auth-service.ts` lower-cases both the stored password and the submitted password before comparing them.

---

## Notes

- Findings are ordered by section, then severity.
