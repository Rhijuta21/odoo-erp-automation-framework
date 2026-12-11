import { Locator, Page, expect } from "@playwright/test";
import { BasePage } from "../common/BasePage";

export class QuotationPage extends BasePage {
  readonly saveButton: Locator;
  readonly confirmButton: Locator;
  readonly createInvoiceButton: Locator;
  readonly deliveryButton: Locator;

  constructor(page: Page) {
    super(page);
    this.saveButton = page.locator(".o_form_button_save");
    this.confirmButton = page.getByRole("button", { name: "Confirm" });
    this.createInvoiceButton = page.getByRole("button", { name: "Create Invoice" });
    this.deliveryButton = page.locator('.o_statusbar_buttons button:has-text("Delivery")');
  }

  async openNewQuotation() {
    await this.open("/odoo/sales/new");
  }

  async reopen(orderReference: string) {
    await this.openRecordByName("sale.order", orderReference, "sales");
  }

  async selectCustomer(customerName: string) {
    const input = this.page.locator('.o_field_widget[name="partner_id"] input');
    await input.click();
    await input.fill(customerName);
    await this.page
      .locator(".o-autocomplete--dropdown-menu li.o-autocomplete--dropdown-item", { hasText: customerName })
      .first()
      .click();
  }

  async addOrderLine(productCode: string, quantity: number) {
    await this.page.getByRole("button", { name: "Add Line", exact: true }).click();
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

    const qtyCell = this.page.locator('div[name="product_uom_qty"] input').last();
    await qtyCell.fill(String(quantity));
    await this.page.keyboard.press("Tab");
  }

  async save() {
    if (await this.saveButton.isVisible().catch(() => false)) {
      await this.saveButton.click();
    }
  }

  async confirmOrder() {
    await this.confirmButton.click();
  }

  async createInvoice() {
    await this.createInvoiceButton.click();
    await this.page.getByRole("button", { name: "Create Draft" }).click();
  }

  async getOrderReference(): Promise<string> {
    const nameField = this.page.locator('.o_field_widget[name="name"] span').first();
    // Sequence assignment after confirm has real variance under load; give
    // this more room than the global expect timeout.
    await expect(nameField).not.toHaveText("New", { timeout: 30_000 });
    return (await nameField.innerText()).trim();
  }
}
