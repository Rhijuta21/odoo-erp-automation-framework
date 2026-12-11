import { Locator, Page } from "@playwright/test";
import { BasePage } from "../common/BasePage";

export class DeliveryPage extends BasePage {
  readonly validateButton: Locator;
  readonly applyButton: Locator;

  constructor(page: Page) {
    super(page);
    this.validateButton = page.getByRole("button", { name: "Validate" });
    this.applyButton = page.getByRole("button", { name: "Apply" });
  }

  async openFromSmartButton(page: Page) {
    await page.getByRole("button", { name: /Delivery/ }).first().click();
  }

  async validate() {
    // A picking created directly (not via a confirmed sale/purchase order)
    // starts in Draft, where Validate is visible but inert -- it needs
    // "Mark as To Do" first to move to Ready before Validate actually
    // does anything.
    const markAsToDo = this.page.getByRole("button", { name: "Mark as To Do" });
    if (await markAsToDo.isVisible().catch(() => false)) {
      await markAsToDo.click();
    }

    if (!(await this.validateButton.isVisible().catch(() => false))) {
      await this.page.getByRole("button", { name: "more_horiz" }).click();
    }
    await this.validateButton.click();
    if (await this.applyButton.isVisible().catch(() => false)) {
      await this.applyButton.click();
    }
  }

}
