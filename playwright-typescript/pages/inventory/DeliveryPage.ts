import { Locator, Page } from "@playwright/test";
import { BasePage } from "../common/BasePage";

export class DeliveryPage extends BasePage {
  readonly validateButton: Locator;
  readonly applyButton: Locator;
  readonly returnButton: Locator;
  readonly returnAllButton: Locator;

  constructor(page: Page) {
    super(page);
    this.validateButton = page.getByRole("button", { name: "Validate" });
    this.applyButton = page.getByRole("button", { name: "Apply" });
    this.returnButton = page.getByRole("button", { name: "Return", exact: true });
    this.returnAllButton = page.getByRole("button", { name: "Return All" });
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

  /**
   * Opens the return wizard for a done delivery/receipt and pre-fills the
   * full originally-moved quantity. The resulting draft picking still
   * needs validate() called on it afterwards -- its "Return All" button
   * sets demand but doesn't itself confirm anything.
   */
  async startReturn() {
    await this.returnButton.click();
    await this.returnAllButton.click();
  }

  /**
   * stock.picking only shows its reference in the breadcrumb once
   * validated, never as an editable H1 field. Mirrors
   * TransferPage.getReference's placeholder-skip fix.
   */
  async getReference(): Promise<string> {
    const crumb = this.page.locator(".o_breadcrumb .o_last_breadcrumb_item, .o_breadcrumb li:last-child").last();
    return (await crumb.innerText()).trim();
  }
}
