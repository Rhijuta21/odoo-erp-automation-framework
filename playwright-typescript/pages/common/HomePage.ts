import { Locator, Page } from "@playwright/test";
import { BasePage } from "./BasePage";

export class HomePage extends BasePage {
  readonly mainNavbar: Locator;
  readonly userMenu: Locator;

  constructor(page: Page) {
    super(page);
    this.mainNavbar = page.locator(".o_main_navbar");
    this.userMenu = page.locator(".o_user_menu");
  }

  async waitUntilLoaded() {
    await this.mainNavbar.waitFor({ state: "visible", timeout: 15_000 });
  }
}
