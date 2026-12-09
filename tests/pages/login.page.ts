import { Locator, Page } from "@playwright/test";

export const INVALID_CREDENTIALS_MESSAGE = "Username or password is incorrect.";

export class LoginPage {
  readonly heading: Locator;
  readonly formTitle: Locator;
  readonly username: Locator;
  readonly password: Locator;
  readonly submitButton: Locator;
  readonly forgotPasswordLink: Locator;
  private readonly main: Locator;

  constructor(readonly page: Page) {
    // Scope to <main>: the header also renders a "Sign In" button when logged out.
    this.main = page.getByRole("main");
    this.heading = this.main.getByRole("heading", { name: "Welcome back!" });
    this.formTitle = this.main.getByRole("heading", {
      level: 2,
      name: "Please sign in to continue",
      exact: true,
    });
    this.username = this.main.getByLabel("Username");
    this.password = this.main.getByLabel("Password", { exact: true });
    this.submitButton = this.main.getByRole("button", { name: "Sign In" });
    this.forgotPasswordLink = this.main.getByRole("link", { name: "I forgot my password" });
  }

  async goto() {
    await this.page.goto("/login");
    // Submit is wired via React onClick; clicking before hydration does a native
    // GET form submit instead. The app exposes no "hydrated" signal, so wait for idle.
    await this.page.waitForLoadState("networkidle");
  }

  async login(username: string, password: string) {
    await this.username.fill(username);
    await this.password.fill(password);
    await this.submitButton.click();
  }

  /** The form-level error (MUI FormHelperText, no role="alert", so matched by text). */
  formError(message: string = INVALID_CREDENTIALS_MESSAGE): Locator {
    return this.main.getByText(message, { exact: true });
  }

  /**
   * Resolves on whichever outcome of a login attempt appears first: the form error
   * or the Campaigns heading after a successful redirect. Wait on this, then assert.
   */
  loginOutcome(): Locator {
    const campaignsHeading = this.page.getByRole("heading", {
      level: 1,
      name: "Campaigns",
      exact: true,
    });
    return this.formError().or(campaignsHeading);
  }
}
