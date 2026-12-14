import { Locator, Page, expect } from "@playwright/test";
import { BasePage } from "../common/BasePage";

export class PurchaseOrderPage extends BasePage {
  readonly confirmOrderButton: Locator;

  constructor(page: Page) {
    super(page);
    this.confirmOrderButton = page.getByRole("button", { name: "Confirm Order", exact: true });
  }

  async openNewRfq() {
    await this.open("/odoo/purchase/new");
  }

  async reopen(orderReference: string) {
    await this.openRecordByName("purchase.order", orderReference, "purchase");
  }

  async selectVendor(vendorName: string) {
    const input = this.page.locator('.o_field_widget[name="partner_id"] input');
    await input.click();
    await input.fill(vendorName);
    await this.page
      .locator(".o-autocomplete--dropdown-menu li.o-autocomplete--dropdown-item", { hasText: vendorName })
      .first()
      .click();
  }

  async addOrderLine(productCode: string, quantity: number, unitPrice: number) {
    await this.page.getByRole("button", { name: "Add a product", exact: true }).click();
    const lastRow = this.page
      .locator("tr", { has: this.page.getByRole("button", { name: "Delete row" }) })
      .last();
    const productInput = lastRow.locator("input").first();
    await productInput.click({ force: true });
    await productInput.fill(productCode);
    await this.page
      .locator(".o-autocomplete--dropdown-menu li.o-autocomplete--dropdown-item", { hasText: productCode })
      .first()
      .click();

    const qtyInput = this.page.locator('div[name="product_qty"] input').last();
    await qtyInput.fill(String(quantity));

    const priceInput = this.page.locator('div[name="price_unit"] input').last();
    await priceInput.fill(String(unitPrice));
    await this.page.keyboard.press("Tab");
  }

  async confirmOrder() {
    await this.confirmOrderButton.click();
  }

  /** Only reachable once the order is in the "To Approve" state (a
   * company with po_double_validation='two_step' routes orders above the
   * threshold here instead of straight to "purchase" on Confirm Order) --
   * and only by a user with enough Purchase rights to self-approve. */
  async approveOrder() {
    await this.page.getByRole("button", { name: "Approve Order" }).click();
  }

  /**
   * The statusbar stepper's "current" class/aria-current can still point
   * at the previous step for a moment after a state-changing click
   * resolves (the model update and the stepper's re-render aren't the
   * same tick) -- poll for the expected label rather than reading the
   * stepper once, which can catch it mid-transition.
   */
  async waitForState(expectedLabel: string) {
    await expect(this.page.locator(".o_arrow_button_current").first()).toHaveText(expectedLabel, {
      timeout: 15_000,
    });
  }

  async openReceiptSmartButton() {
    await this.page.getByRole("button", { name: /Receipt/ }).first().click();
    await expect(this.page.getByRole("button", { name: "Validate", exact: true })).toBeVisible();
  }

  /**
   * This Odoo build exposes no stable "Create Bill" UI button on a fully
   * received PO -- Purchase's record-level Actions menu only has
   * Print/Duplicate/Delete/Share, and the "Bill Matching" smart button
   * opens a reconciliation report that *matches* existing bills rather
   * than creating one. The real action (confirmed via direct RPC
   * exploration) is the public method purchase.order.action_create_invoice
   * -- the same call a "Create Bill" button would make. Invoking it via an
   * authenticated in-page fetch (reusing the browser's own session) is the
   * closest stable equivalent; everything downstream (post, pay) is still
   * driven through the real UI.
   */
  async createBillViaAction(orderReference: string): Promise<void> {
    await this.page.evaluate(async (orderName) => {
      async function callKw(model: string, method: string, args: unknown[]): Promise<any> {
        const response = await fetch("/web/dataset/call_kw", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", method: "call", params: { model, method, args, kwargs: {} } }),
        });
        const body = await response.json();
        if (body.error) {
          throw new Error(JSON.stringify(body.error));
        }
        return body.result;
      }
      const orders = await callKw("purchase.order", "search_read", [[["name", "=", orderName]], ["id"]]);
      await callKw("purchase.order", "action_create_invoice", [[orders[0].id]]);
    }, orderReference);
  }

  async openVendorBillSmartButton() {
    await this.page.getByRole("button", { name: /Vendor Bill/ }).first().click();
  }

  async getOrderReference(): Promise<string> {
    const nameField = this.page.locator('.o_field_widget[name="name"] span').first();
    // Sequence assignment after confirm has real variance under load; give
    // this more room than the global expect timeout.
    await expect(nameField).not.toHaveText("New", { timeout: 30_000 });
    return (await nameField.innerText()).trim();
  }
}
