import { Locator, Page, expect } from "@playwright/test";
import { BasePage } from "../common/BasePage";

export class ProductPage extends BasePage {
  readonly saveButton: Locator;

  constructor(page: Page) {
    super(page);
    this.saveButton = page.locator(".o_form_button_save");
  }

  async openNewProduct() {
    await this.open("/odoo/inventory/products/new");
  }

  async createStorableProduct(name: string, code: string, categoryName: string, cost: number) {
    await this.page.getByPlaceholder("e.g. Cheese Burger").fill(name);
    await this.page.locator(".o_field_widget[name='is_storable'] input").click();
    await this.page.locator(".o_field_widget[name='categ_id'] input").click();
    await this.page.getByText(categoryName, { exact: true }).click();
    await this.page.locator(".o_field_widget[name='default_code'] input").fill(code);
    await this.page.locator(".o_field_widget[name='standard_price'] input").fill(String(cost));
    await this.save();
  }

  async save() {
    if (await this.saveButton.isVisible().catch(() => false)) {
      await this.saveButton.click();
    }
  }

  async getQuantityOnHand(): Promise<number> {
    const text = await this.page.getByText("On Hand", { exact: false }).first().innerText();
    const match = text.match(/[\d,.]+/);
    return match ? parseFloat(match[0].replace(/,/g, "")) : 0;
  }
}
