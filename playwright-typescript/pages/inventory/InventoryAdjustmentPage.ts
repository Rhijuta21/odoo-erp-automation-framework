import { Page } from "@playwright/test";
import { BasePage } from "../common/BasePage";

export class InventoryAdjustmentPage extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  /**
   * Performs a physical-count adjustment the same way the Inventory
   * Adjustments UI's "Counted Quantity" field + "Apply" button would:
   * set stock.quant.inventory_quantity, then call action_apply_inventory.
   * Invoked via an authenticated in-page fetch for the same reason as
   * PurchaseOrderPage.createBillViaAction -- this is the exact public
   * action a UI button calls, just without hunting a specific button
   * locator for a wizard that renders differently per Odoo view config.
   */
  async setCountedQuantity(productCode: string, locationName: string, newQuantity: number) {
    await this.page.evaluate(
      async ({ productCode, locationName, newQuantity }) => {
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

        const products = await callKw("product.product", "search_read", [
          [["default_code", "=", productCode]],
          ["id"],
        ]);
        const productId = products[0].id;

        // Exact match: "like" would also match this location's own
        // children (e.g. "WH1/Stock" substring-matches "WH1/Stock/QA Shelf
        // A" too), picking the wrong quant row depending on result order.
        const locations = await callKw("stock.location", "search_read", [
          [["complete_name", "=", locationName]],
          ["id"],
        ]);
        const locationId = locations[0].id;

        const quants = await callKw("stock.quant", "search_read", [
          [
            ["product_id", "=", productId],
            ["location_id", "=", locationId],
          ],
          ["id", "quantity"],
        ]);

        if (quants.length > 0) {
          // Odoo can hold more than one quant row for the same
          // product+location (e.g. split by lot/package) -- on-hand is
          // their sum, so writing the target count onto just the first
          // row while ignoring the others' quantity silently applies the
          // wrong delta. Adjust only the first row, but by however much
          // makes the SUM converge on newQuantity.
          const sumOfOthers = quants.slice(1).reduce((total: number, q: any) => total + q.quantity, 0);
          await callKw("stock.quant", "write", [[quants[0].id], { inventory_quantity: newQuantity - sumOfOthers }]);
          await callKw("stock.quant", "action_apply_inventory", [[quants[0].id]]);
        } else {
          const newQuantId = await callKw("stock.quant", "create", [
            [{ product_id: productId, location_id: locationId, inventory_quantity: newQuantity }],
          ]);
          await callKw("stock.quant", "action_apply_inventory", [[newQuantId[0]]]);
        }
      },
      { productCode, locationName, newQuantity }
    );
  }
}
