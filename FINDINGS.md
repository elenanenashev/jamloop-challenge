# Quality Findings

These findings come from exploratory testing of the app and from reading its source code. Each finding names the automated test that covers it, if there is one. Tests that cover open bugs are tagged `@bug` and fail until the bug is fixed.

The brief asks for 3-5 findings; the five Key findings cover the requested categories, and a few additional observations follow.

Open questions are requirements that need a product decision before they can be tested; recommendations are UX improvements, not defects.

All numbered findings (F-01 to F-11) were confirmed manually in the running app on Dec 7-8, 2026 (Chrome, macOS, America/New_York timezone). Test logins: `1@test.com` / `Test123` and `2@test.com` / `Test123`.

| ID   | Title                                                                  | Category                       | Severity | Covering test                                                            | Section |
| ---- | ---------------------------------------------------------------------- | ------------------------------ | -------- | ------------------------------------------------------------------------ | ------- |
| F-01 | A customer can open another customer's campaign by URL                 | Security (access control)      | High     | `tests/specs/access-control.spec.ts` (`@bug`)                            | Key     |
| F-02 | Editing a campaign corrupts its data (dates swapped, devices dropped)  | Functional                     | High     | `tests/specs/edit-campaign.spec.ts` (2 × `@bug`)                         | Key     |
| F-03 | Campaign form validation accepts invalid input and rejects valid input | Edge cases                     | Medium   | `tests/specs/campaign-validation.spec.ts` (5 × `@bug`)                   | Key     |
| F-04 | Testability and automation challenges                                  | Testability / hard to automate | Medium   | None yet                                                                 | Key     |
| F-05 | Keyboard and screen-reader barriers                                    | Accessibility                  | Medium   | `tests/specs/campaign-validation.spec.ts` (`@bug`, issue 2 only)         | Key     |
| F-10 | Unsigned session cookie lets a user impersonate another customer       | Security (authentication)      | High     | `tests/specs/access-control.spec.ts` (`@bug`)                            | Other   |
| F-06 | Login can submit credentials in the URL as plain text                  | Security                       | Medium   | `tests/specs/auth.spec.ts` (`@bug`)                                      | Other   |
| F-07 | Dates shown in UTC on the list but local time on the form              | Usability                      | Medium   | None yet                                                                 | Other   |
| F-08 | Password check is case-insensitive                                     | Security                       | Medium   | `tests/specs/auth.spec.ts` › "password check is case-sensitive" (`@bug`) | Other   |
| F-09 | Navigation dead ends                                                   | Usability                      | Low      | `tests/specs/navigation.spec.ts` (2 × `@bug`)                            | Other   |
| F-11 | The create campaign page is reachable when logged out                  | Security                       | Low      | `tests/specs/navigation.spec.ts` (`@bug`)                                | Other   |

---

## Key findings

### F-01: A customer can open another customer's campaign by URL

- **Category:** Security (access control)
- **Severity:** High
- **Covering test:** `tests/specs/access-control.spec.ts` › "customer 2 cannot open customer 1's campaign by URL" (`@bug`). The same file checks that the list is filtered correctly (passes).

**Description**
Any logged-in customer can open any campaign's edit page by typing its ID into the URL, including campaigns that belong to another customer. The page shows all of that campaign's details.

**Steps to reproduce**
1. Log in as `2@test.com`. The campaigns list shows only Campaign Three and Campaign Four.
2. Go to `/customer/campaigns/1`.

**Expected:** A 404 or "access denied" page.

**Actual:** The edit form opens with customer 1's Campaign One, showing its budget, dates, publishers, devices, demographics and geography.

**Root cause:** `getCampaignById()` in `src/lib/mock-db.ts` ignores its `_userId` parameter and looks the campaign up by ID alone.

**Related:** F-10. The server takes the customer's identity from an unsigned cookie, so even a fixed ownership check can be bypassed by editing that cookie. Both must be fixed.

**Note:** `updateCampaign()` does check the owner. So if customer 2 saves the form, the change is probably dropped without an error while the app still redirects as if it succeeded. This is not confirmed yet.

---

### F-02: Editing a campaign corrupts its data (dates swapped, devices dropped)

- **Category:** Functional
- **Severity:** High
- **Covering test:** `tests/specs/edit-campaign.spec.ts` › "saving without changes keeps start before end" and "adding a device persists it" (both `@bug`)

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
- **Covering test:** `tests/specs/campaign-validation.spec.ts` › budget `"abc"` (not a number), `"-100"` (negative) and `"0"` (zero) are rejected, "a ZIP+4 code is accepted", and "a start date in the past is rejected" (all five `@bug`). Item 7 is documented, not automated (see F-04).

**Description**
The budget, date and geography fields are checked too loosely in some places and too strictly in others. When a value is rejected, the error just says "Invalid" and doesn't explain the expected format.

**Steps to reproduce** (create form, logged in as `1@test.com`, all other fields valid)
1. Budget `abc`: the campaign is created, and opening it again shows "$ abc USD".
   - Budget `-100` is also accepted. Observed when editing Campaign One: the save succeeds and the reopened form shows "$ -100 USD". Create and edit use the same schema, so create behaves the same way.
   - Budget `0` is also accepted. Observed on the create form: a campaign "Budget Zero" with budget `0` is created, and reopening it shows "$ 0 USD".
2. Country `Bulgaria`, City `Sofia`, State `N/A`, Zip `80134` (a Colorado ZIP code): accepted. Country `USA`, State `PA`, Zip `00623` (a Puerto Rico ZIP code) was accepted too. Nothing checks that the geography fields agree with each other.
3. Zip `80134-1234` (a valid US ZIP+4): rejected with "Invalid".
4. Zip `1000` (Sofia's real postal code) with Country `Bulgaria`: rejected with "Invalid".
5. Country `United States, Canada` (observed when editing Campaign One): the save succeeds, and the list shows Country "United States, Canada" while the campaign still has a single State, City and ZIP. Country is free text (`V.string("Country")`), so it accepts several countries, typos or any text, while the rest of the geography model describes one location. There is no automated test for this: the requirements don't say whether a campaign targets one country or several, or whether it is US-only. That decision is documented in the README.
6. **Dates in the past are accepted when typed.** Start Date `01/01/2020` and End Date `01/31/2020`, typed into the fields of an otherwise valid campaign ("Calendar Date"): the campaign is created, and the list shows `2020-01-01` / `2020-01-31`. The pickers use `disablePast`, which only greys out past days in the calendar pop-up. Typed dates bypass it: MUI's own validation error isn't wired into the form (the wrapper doesn't use `onError`), and the zod schema only checks end > start, never against today. The intent is clear from `disablePast`, so this is not just an assumption.
7. **Same start and end date is rejected, though the error message implies it is allowed.** Start Date and End Date set to the same day: the form shows "End date must be on or after start date." The message says "on or after" (>=), but the rule in `src/types/campaign.ts` is `endDate > startDate`. This is documented, not automated: the pickers are date-only, but each field keeps the time of day of its default (`dayjs()` and `dayjs().add(1, "day")`, computed a moment apart), and the rule compares full timestamps. Through the UI, equal start and end timestamps can't be produced deterministically against the `>` rule without controlling the clock (see F-04).

**Expected:**
- Budget must be a number greater than zero. The requirements don't define budget rules, so treating zero and negative budgets as invalid is an assumption, documented in the README.
- ZIP+4 codes are accepted.
- The start date is today or later, enforced in the schema, not only by the calendar UI.
- The same-day rule and its message agree: either allow same-day campaigns (`>=`, compared by calendar day) or correct the message to "after". Taking the message as the intent, same-day should be allowed.
- Country and postal code rules are consistent: either targeting is US-only with a fixed or selected country, or each country has its own postal code format.
- Country is chosen from a list (or fixed to "United States" if targeting is US-only), not typed as free text, and State and ZIP are validated against the selected country.
- Error messages state the expected format.

**Actual:** As described in the steps. The Budget and Zip errors say only "Invalid".

**Root cause:**
- `src/types/campaign.ts`: the budget regex `/[0-9]*/` has no anchors, so it matches any string.
- `src/types/target-geography.ts`: the zip regex expects a dash followed by 3 digits instead of 4, and has no custom error message.
- Country is a free-text field.
- `src/types/campaign.ts`: the date rule only compares end with start, with `>` (not `>=`) and including the time of day. `disablePast` in `base-campaign-form.tsx` only affects the calendar, and `form-date-picker-field.tsx` doesn't pass MUI's validation errors (`onError`) to the form.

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
- **Route protection is per page.** There is no middleware. A customer route redirects to `/login` only because its data call reaches `assertSession()` (`src/utils/auth.ts`). A page that skips that call is open to logged-out users, and no single check covers every route. The create page is a live example (F-11).
- **Complex MUI controls.** The MUI date picker uses a segmented input, and MUI multi-selects show their options in a pop-up rendered outside the form. Both need custom page-object helpers.
- **Shared global data.** The mock database is one in-memory store shared by every test worker, with no way to reset or reseed it. Tests can't rely on or change the seeded campaigns, so each test creates its own uniquely named campaigns. Data only resets when the server restarts.
- **Time-dependent dates.** Seeded dates are relative to "now", and the list shows dates in UTC (see F-07). Date checks therefore depend on the time of day and the timezone, so tests must calculate expected dates instead of hard-coding them.
- **Same-day date boundary.** It can't be tested deterministically through the date-only pickers, because validation compares full timestamps and each field keeps its default's time of day (F-03 item 7). A reliable test needs a controlled clock (for example Playwright's `page.clock`) so the two defaults get equal timestamps.
- **No API for test data.** All data changes go through Next.js Server Actions. There is no REST API for setting up test data, so every precondition is built through the UI, which is slower and more brittle.
- **No way to clean up test data.** With a persistent backend, test data would need cleanup or isolation. The `E2E ` name prefix on test campaigns already marks them for cleanup, but there is no API, reset endpoint or delete feature to remove them. Today the in-memory server, restarted for each run, avoids the problem.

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

### F-05: Keyboard and screen-reader barriers: double tab stops, focus not moved to errors

- **Category:** Accessibility
- **Severity:** Medium
- **Covering test:** Issue 2: `tests/specs/campaign-validation.spec.ts` › "submitting an empty form moves focus to the first invalid field" (`@bug`). Issue 1 (double tab stops) is checked manually.

**Description**
Two confirmed issues make the app harder to use with a keyboard or a screen reader:
1. Several controls are a button inside a link. Keyboard users have to press Tab twice to get past each one, and screen readers announce them as a link that contains a button.
2. When the campaign form is submitted with errors, focus doesn't move to the first invalid field and nothing is announced, so keyboard and screen-reader users aren't told what went wrong or where.

A Lighthouse 13.5.0 accessibility audit (desktop, create page) scored 100 and flagged neither issue. Issue 2 only appears after the form is submitted, which a page-load audit doesn't do. Both issues were found by manual keyboard testing, which shows automated scans are not enough on their own.

#### Issue 1: Buttons wrapped in links create double tab stops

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

#### Issue 2: Focus is not moved to the first error, and errors are not announced

**Steps to reproduce**
1. Go to `/customer/campaigns/create`.
2. Leave all fields empty and click **Create Campaign**.
3. Check where focus is: press a letter key.

**Expected:**
- Focus moves to the first invalid field (Name), which scrolls into view.
- The errors are announced to screen readers.
- Optionally, an error summary appears at the top of the form.

**Actual:**
- The field errors appear, but Name shows no focus state, and typing a letter puts nothing into Name.
- Keyboard focus stays on the submit button, and the page stays scrolled to the bottom. On this long form the user sees only the last errors.
- Nothing is announced to screen readers: the errors have no `role="alert"` or `aria-live` (see F-04).

**Likely cause** (from reading the code): react-hook-form's `shouldFocusError` is on by default, but the MUI wrappers in `src/components/ui/form/controls/` spread `field` (including `field.ref`) onto the outer MUI component instead of passing it as `inputRef` to the `<input>`, so its `focus()` call has no effect.

---

## Other observations

### F-10: Unsigned session cookie lets a user impersonate another customer

- **Category:** Security (authentication) · **Severity:** High
- **Covering test:** `tests/specs/access-control.spec.ts` › "a tampered session id is not honored" (`@bug`)

**Description**
The session cookie `SESSION_TOKEN` is plain JSON (URL-encoded), not a signed token. Decoded, it reads `{"expires":"...","id":"1","roles":["customer"],"firstName":"Customer","lastName":"One"}`. The server trusts whatever the cookie says, so anyone who edits `id` becomes that customer, with full access to their campaigns. The same applies to `roles` and `expires`, and the server never checks `expires` itself. The developers' own comment in `mock-auth-service.ts` notes that a real app would use a signed JWT.

This is the authentication-level counterpart of F-01. F-01 is a missing ownership check on one page; it happens with a genuine session. F-10 breaks every page, because the server can't trust the identity it checks against. Fixing one does not fix the other.

**Steps to reproduce**
1. Log in as `1@test.com`. The list shows Campaign One, Two and Five.
2. In Chrome DevTools, open Application › Cookies › `http://localhost:3000` and edit `SESSION_TOKEN`: change `%22id%22%3A%221%22` (`"id":"1"`) to `%22id%22%3A%222%22` (`"id":"2"`).
3. Reload `/customer/campaigns`.

**Expected:** The token is signed and verified on the server. A tampered token is rejected, and the session is treated as invalid (redirect to login).

**Actual:** The app treats the browser as customer 2: the list shows Campaign Three and Campaign Four. Per the code, creates and edits are also made as customer 2 (not checked manually).

**Root cause:**
- `src/features/auth/actions/login-action.ts` stores the token from `createToken()` (`src/lib/mock-auth-service.ts`) as `JSON.stringify(token)`, with no signature.
- `getSession()` in `src/utils/auth.ts` reads it back with `JSON.parse` and no verification. Every customer page and server action gets the user id this way.

`httpOnly` keeps page scripts from reading the cookie, but it does not stop the user from editing it.

---

### F-06: Login can submit credentials in the URL as plain text

- **Category:** Security · **Severity:** Medium
- **Covering test:** `tests/specs/auth.spec.ts` › "login never puts credentials in the URL" (`@bug`, JavaScript disabled)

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

### F-09: Navigation dead ends

- **Category:** Usability · **Severity:** Low
- **Covering test:** `tests/specs/navigation.spec.ts` › "I forgot my password" leads to a password reset page, and logged in: home "Create a campaign" opens the create form (both `@bug`)

**Observations**
1. **"I forgot my password" does nothing.** On `/login`, clicking the link leaves the user on the same page. It is `<Link href={""}>` in `src/features/auth/components/login/login-form.tsx`, and there is no password-reset page or action anywhere in `src/`. A locked-out user has no way to recover, and screen readers announce it as a normal, working link.
2. **Home "Create a campaign" doesn't open the create form.** The button in `src/app/page.tsx` links to `/customer/campaigns`, not `/customer/campaigns/create`.
   - Logged in: it lands on the campaigns list (confirmed).
   - Logged out: it goes to `/login`, and after signing in the user lands on the list, not the form they asked for.

**Expected:**
- The link leads to a password reset flow, or is removed until one exists.
- The button opens the create form.
- After login, users return to the page they were going to.

---

### F-11: The create campaign page is reachable when logged out

- **Category:** Security · **Severity:** Low
- **Covering test:** `tests/specs/navigation.spec.ts` › "the create page redirects to login when logged out" (`@bug`). The same block checks that the edit page does redirect (passes).

**Description**
`/customer/campaigns/create` renders the full create form for anonymous users. There is no middleware, the customer layout has no session check, and the page makes no data call, so it never reaches `assertSession()` (see F-04). The edit page, by contrast, redirects to `/login` because it fetches the campaign.

Submitting the form while logged out doesn't redirect to `/login` either. `assertSession()` calls `redirect("/login")`, which works by throwing Next's `NEXT_REDIRECT` control-flow error. The Server Action's `try`/`catch` catches it like any other error, so the user sees the generic "Something went wrong…" message and stays on the page. Nothing is created.

Severity is Low: no customer data is exposed and nothing can be created. But an authenticated screen is reachable, and submitting gives a misleading error instead of sending the user to login.

**Steps to reproduce** (confirmed manually)
1. Log out, or open a private window.
2. Go to `/customer/campaigns/create`: the create form is shown, with no redirect.
3. Fill in a valid campaign and click **Create Campaign**.

**Expected:**
- Every `/customer` route requires a session, enforced in one place (middleware or a session check in the customer layout).
- Server Actions re-throw Next's redirect errors instead of catching them, so an expired or missing session sends the user to `/login`.

**Actual:**
- Step 2: the form renders.
- Step 3: the page stays on the form and shows "Something went wrong, your campaign couldn't be created right now. Please try again soon." No campaign is created.

**Root cause:**
- Protection is per page, through data calls, with no middleware (F-04). `src/app/customer/campaigns/create/page.tsx` has no data call, and `src/app/customer/layout.tsx` only renders its children.
- `src/features/campaigns/actions/create-campaign-action.ts` wraps the service call in a `try`/`catch` that catches everything, including the redirect thrown by `assertSession()`. `update-campaign-action.ts` has the same pattern. Per the code (not checked manually), a session that expires while the edit form is open would also give a generic error on Save instead of a redirect to login.

---

## Open questions (requirements to clarify)

Each item gives the question, then what the app does today: from `src/` or confirmed manually, otherwise "not checked".

- **Name:** Minimum and maximum length? Allowed characters? Leading and trailing spaces (today trimmed by `V.string`)? Whitespace-only names (today rejected as empty after trimming)? May two campaigns share a name? Per the code, yes: `createCampaign()` in `src/lib/mock-db.ts` has no uniqueness check (not checked manually). The list identifies campaigns only by name, so duplicates are hard to tell apart.
- **Budget:** Whole numbers only, or decimals (`200` vs `200.56`)? Currency formats (`$200`, `1,000`)? A maximum? Total or daily budget? Today any string is accepted (F-03). Assumed for tests: a number greater than zero.
- **Dates:** May a campaign start today? Same start and end day: see F-03 item 7 (the message and the rule disagree; the message is taken as the intent). Past start dates are clearly not intended (`disablePast`; F-03 item 6), but once that is enforced: should a campaign that has already started stay editable, and with which date rules?
- **Country:** US-only or international? Which forms are accepted? Today `USA`, `United States` and `United States, Canada` are all accepted (confirmed), so the same country can be stored in different forms. One country or several (F-03 item 5)?
- **State:** Code or full name (`VA`, `Va`, `Virginia`)? A list or free text? `N/A` for countries without states? Today any non-empty text is accepted.
- **City:** Minimum and maximum length? Allowed characters? Today any non-empty text is accepted.
- **ZIP / postal code:** US 5-digit and ZIP+4 only, or per-country formats? Allowed characters? Today only `12345` or `12345-123` is accepted (F-03).
- **Field lengths:** No maximum length is enforced on any text field (Name, Country, State, City) or on Budget. `V.string()` in `src/utils/validation.ts` has no `.max()`, and the inputs set no `maxLength`, so arbitrarily long values are accepted (per the code; not checked manually). What are the intended limits? They matter for storage, for display (the list and the form) and against abuse.
- **Gender:** Single-select (Male / Female / Any), while Ages, Devices and Publishers are multi-select. Single-select is consistent because "Any" covers both. The open question is whether "Any" includes viewers whose gender is unknown, which affects reach.
- **Defaults:** Should Gender default to "Any" and the dates to today and tomorrow (today's behaviour), or should the user choose explicitly?
- **Campaign list:** What is the default sort order? Today it is creation order: seed campaigns first, new ones appended. Is there a page size or pagination? Search, or sorting by column? None of these exist today.
- **Logo destination:** When logged in, the JamLoop logo links to `/`, the marketing home page, whose "Create a campaign" button then goes to the campaigns list: a detour. Should the logo go to the dashboard (campaigns list) once logged in? Today it always links to `/` (`src/components/layout/header/page-header.tsx`).
- **Session length:** The session cookie expires 24 hours after login (`dayjs().add(1, "day")` in `src/lib/mock-auth-service.ts`), with no inactivity timeout. For an ad platform that controls budgets, is a fixed 24-hour session with no idle timeout acceptable? Related: F-10 (the server never checks `expires` itself).

---

## Recommendations (UX)

- Mark required fields with an asterisk and say "All fields are required" above the form. Today every field is required, but nothing says so until the user submits.
- Add placeholder or helper text with an example for format-sensitive fields (Budget "e.g. 5000.00", ZIP "12345 or 12345-6789"), and use specific error messages instead of "Invalid".
- Keep the submit button enabled rather than disabling it until the form is complete. A disabled button doesn't tell the user what's missing, and screen readers often skip it. Validate on submit, show field errors, and move focus to the first error. react-hook-form tries to focus the first invalid field by default; today it does not work (F-05).
- Replace the generic required-field messages. They all come from one template (`${name} is required.`), which gives "Devices is required.", "Publishers is required." and "Ages is required.". Use field-specific wording such as "Select at least one device."
- If targeting is US-only: pre-fill or lock Country to "United States", and make State a dropdown (50 states + DC) that stores a standard code.
- Make Budget a numeric or currency input with a defined minimum, maximum and number of decimals.
- Define and enforce maximum lengths on the text inputs, and a sane maximum on Budget, both in the schema and with `maxLength` on the inputs. Today there are none (see Open questions, "Field lengths").
- Give the End Date picker `minDate` = the chosen start date, so an invalid range can't be picked.
- Show dates in the user's locale: the format is fixed to US `MM/DD/YYYY` regardless of locale.
- Make defaults deliberate: the "Any" gender default silently creates an untargeted campaign, and a start date of today launches it immediately.
- Show a success confirmation after Create and Save. Today the app only redirects, which also hides failed saves (see F-02).
- Warn on duplicate campaign names, or show another distinguishing column in the list (for example ID or created date).
- Add search, column sorting and pagination to the campaigns list before customers accumulate many campaigns.
- After login, return users to the page they were going to (see F-09).
- Show who is logged in (name or avatar in the header). The session token already contains firstName/lastName ('Customer One'), but the UI never displays it; agencies managing several accounts need to see which account they are in.
- Add an explicit Cancel to the Create and Edit forms that returns to the list. Today the forms have no Cancel or Back control; the only way out without saving is the header.
- When logged in, make the logo go to the dashboard (campaigns list) instead of the marketing home page (see Open questions, "Logo destination").

---

## Notes

- Findings are ordered by section, then severity.
