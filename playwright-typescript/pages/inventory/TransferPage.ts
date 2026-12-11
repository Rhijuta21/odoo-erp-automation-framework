import { Locator, Page } from "@playwright/test";
import { BasePage } from "../common/BasePage";

export class TransferPage extends BasePage {
  readonly newButton: Locator;

  constructor(page: Page) {
    super(page);
    this.newButton = page.getByRole("button", { name: "New", exact: true });
  }

  async openOperationType(cardTitle: string) {
    await this.open("/odoo/inventory");
    const card = this.page.locator("article.o_kanban_record", { hasText: cardTitle });
    await card.getByRole("button", { name: "Open" }).click();
  }

  async createNew() {
    await this.newButton.click();
  }

  async setDestinationLocation(locationName: string) {
    const input = this.page.locator(".o_field_widget[name='location_dest_id'] input");
    // Typing character-by-character (pressSequentially) into this
    // pre-populated field triggers the autocomplete's own auto-select
    // once a unique prefix match exists mid-keystroke, jumping focus away
    // before the full string is typed. fill() sets the value atomically
    // and still fires the input event the dropdown needs to populate.
    await input.click();
    await input.fill(locationName);
    await this.page
      .locator(".o-autocomplete--dropdown-menu li.o-autocomplete--dropdown-item", { hasText: locationName })
      .first()
      .click();
  }

  async addProductLine(productCode: string, quantity: number) {
    await this.page.getByText("Add a Product", { exact: true }).click();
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

    const qtyInput = this.page.locator('div[name="product_uom_qty"] input').last();
    await qtyInput.fill(String(quantity));
    await this.page.keyboard.press("Tab");
  }

  /**
   * Unlike sale.order/purchase.order, stock.picking doesn't show its name
   * as a big editable-looking H1 field -- it's assigned only once the
   * record is actually saved/validated, and then shown solely in the
   * breadcrumb's last crumb. Call this after validate(), not before.
   */
  async getReference(): Promise<string> {
    const crumb = this.page.locator(".o_breadcrumb .o_last_breadcrumb_item, .o_breadcrumb li:last-child").last();
    return (await crumb.innerText()).trim();
  }
}
