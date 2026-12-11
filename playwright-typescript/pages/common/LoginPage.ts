import { Locator, Page } from "@playwright/test";
import { BasePage } from "./BasePage";
import { HomePage } from "./HomePage";

export class LoginPage extends BasePage {
  readonly loginInput: Locator;
  readonly passwordInput: Locator;
  readonly submitButton: Locator;
  readonly loginError: Locator;

  constructor(page: Page) {
    super(page);
    this.loginInput = page.locator("#login");
    this.passwordInput = page.locator("#password");
    this.submitButton = page.locator("button[type='submit']");
    this.loginError = page.locator(".alert-danger");
  }

  async loginAs(login: string, password: string): Promise<HomePage> {
    await this.loginInput.fill(login);
    await this.passwordInput.fill(password);
    await this.submitButton.click();
    return new HomePage(this.page);
  }
}
