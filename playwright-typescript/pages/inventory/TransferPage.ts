import { Locator, Page } from "@playwright/test";
import { BasePage } from "../common/BasePage";

export class TransferPage extends BasePage {
  private pendingOperationTypeCardTitle = "";

  constructor(page: Page) {
    super(page);
  }

  /** Only confirms the operation type's kanban card exists -- the actual
   * navigation happens in createNew(), which needs the card title to
   * resolve the operation type id. */
  async openOperationType(cardTitle: string) {
    await this.open("/odoo/inventory");
    await this.page.locator("article.o_kanban_record", { hasText: cardTitle }).waitFor();
    this.pendingOperationTypeCardTitle = cardTitle;
  }

  /**
   * Clicking the kanban card's action button and then a separate "New"
   * button raced Owl's re-render between the two clicks and occasionally
   * created two separate draft pickings for one logical "New" click
   * (confirmed via direct DB inspection: two near-identical draft
   * stock.picking rows created milliseconds apart), even with a settle
   * pause between the clicks. Creating the record directly via an
   * authenticated in-page fetch -- the same technique already used
   * elsewhere in this codebase when no stable UI button exists --
   * removes the race entirely by making creation a single atomic call.
   */
  async createNew() {
    const cardTitle = this.pendingOperationTypeCardTitle;
    const id = await this.page.evaluate(async (cardTitle) => {
      async function callKw(model: string, method: string, args: unknown[]): Promise<any> {
        const response = await fetch("/web/dataset/call_kw", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", method: "call", params: { model, method, args, kwargs: {} } }),
        });
        const body = await response.json();
        if (body.error) throw new Error(JSON.stringify(body.error));
        return body.result;
      }
      const types = await callKw("stock.picking.type", "search_read", [[["name", "like", cardTitle]], ["id"]]);
      const ids = await callKw("stock.picking", "create", [[{ picking_type_id: types[0].id }]]);
      return ids[0];
    }, cardTitle);
    // "/odoo/inventory/<id>" resolves to the Inventory app's default
    // model (not stock.picking) and lands on the wrong record -- the
    // explicit-model form "/odoo/<model>/<id>" is what actually opens
    // this picking's form view directly.
    await this.open(`/odoo/stock.picking/${id}`);
  }

  async setDestinationLocation(locationName: string) {
    const input = this.page.locator(".o_field_widget[name='location_dest_id'] input");
    const dropdownItem = this.page
      .locator(".o-autocomplete--dropdown-menu li.o-autocomplete--dropdown-item", { hasText: locationName })
      .first();
    // Typing character-by-character (pressSequentially) into this
    // pre-populated field triggers the autocomplete's own auto-select
    // once a unique prefix match exists mid-keystroke, jumping focus away
    // before the full string is typed. fill() sets the value atomically
    // and still fires the input event the dropdown needs to populate --
    // but that dropdown can occasionally not open at all off a single
    // fill() (observed on a freshly-created record's first interaction
    // with this field); re-clicking the input nudges Owl's autocomplete
    // to reopen against the value already there.
    await input.click();
    await input.fill(locationName);
    const opened = await dropdownItem
      .waitFor({ state: "visible", timeout: 5_000 })
      .then(() => true)
      .catch(() => false);
    if (!opened) {
      await input.click();
    }
    await dropdownItem.click();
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
