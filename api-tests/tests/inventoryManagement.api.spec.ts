import { test, expect } from "@playwright/test";
import { OdooJsonRpcClient } from "../src/odooJsonRpcClient";

const DB = process.env.ODOO_DB ?? "odoo_qa";
const CUSTOMER_EMAIL = "qa.customer.one@example.test";
const CATEGORY_NAME = "QA Storable Goods";
const WAREHOUSE_CODE = "WH1";

test.describe("Inventory Management @api", () => {
  test("product flows through receipt, internal transfer, count adjustment, reservation and delivery via the JSON-RPC API alone", async ({
    request,
  }) => {
    const client = new OdooJsonRpcClient(request, DB);
    await client.authenticate("qa.business.admin@example.test", "QaTest@12345");

    const [customer] = await client.searchRead("res.partner", [["email", "=", CUSTOMER_EMAIL]], ["id"]);
    const [category] = await client.searchRead("product.category", [["name", "=", CATEGORY_NAME]], ["id"]);
    const [warehouse] = await client.searchRead(
      "stock.warehouse",
      [["code", "=", WAREHOUSE_CODE]],
      ["id", "lot_stock_id", "view_location_id"]
    );
    expect(customer, "seeded customer must exist").toBeTruthy();
    expect(category, "seeded product category must exist").toBeTruthy();
    expect(warehouse, "seeded warehouse must exist").toBeTruthy();

    const stockLocationId = warehouse.lot_stock_id[0];
    const [shelfLocation] = await client.searchRead(
      "stock.location",
      [["complete_name", "=", "WH1/Stock/QA Shelf A"]],
      ["id"]
    );
    expect(shelfLocation, "seeded child location WH1/Stock/QA Shelf A must exist").toBeTruthy();

    const unique = Date.now();
    const productCode = `QA-INV-API-${unique}`;

    // 1. Create a storable product (costing method lives on the category)
    const productTemplateId = await client.create("product.template", {
      name: `QA Inventory API Widget ${unique}`,
      default_code: productCode,
      categ_id: category.id,
      is_storable: true,
      standard_price: 20,
    });
    const [productTemplate] = await client.searchRead(
      "product.template",
      [["id", "=", productTemplateId]],
      ["product_variant_id", "uom_id"]
    );
    const productId = productTemplate.product_variant_id[0];
    const uomId = productTemplate.uom_id[0];

    // 2. Receive 100 units (Receipt)
    const [receiptType] = await client.searchRead(
      "stock.picking.type",
      [
        ["warehouse_id", "=", warehouse.id],
        ["code", "=", "incoming"],
      ],
      ["id", "default_location_src_id"]
    );
    const receiptId = await client.create("stock.picking", {
      picking_type_id: receiptType.id,
      location_id: receiptType.default_location_src_id[0],
      location_dest_id: stockLocationId,
      move_ids: [[0, 0, { product_id: productId, product_uom_qty: 100, uom_id: uomId }]],
    });
    await client.callButton("stock.picking", [receiptId], "action_confirm");
    await client.callButton("stock.picking", [receiptId], "button_validate");
    const [receipt] = await client.searchRead("stock.picking", [["id", "=", receiptId]], ["state"]);
    expect(receipt.state).toBe("done");

    // 3. Internal transfer 30 units to the QA Shelf A child location
    const [internalType] = await client.searchRead(
      "stock.picking.type",
      [
        ["warehouse_id", "=", warehouse.id],
        ["code", "=", "internal"],
      ],
      ["id"]
    );
    const transferId = await client.create("stock.picking", {
      picking_type_id: internalType.id,
      location_id: stockLocationId,
      location_dest_id: shelfLocation.id,
      move_ids: [[0, 0, { product_id: productId, product_uom_qty: 30, uom_id: uomId }]],
    });
    await client.callButton("stock.picking", [transferId], "action_confirm");
    await client.callButton("stock.picking", [transferId], "action_assign");
    await client.callButton("stock.picking", [transferId], "button_validate");
    const [transfer] = await client.searchRead("stock.picking", [["id", "=", transferId]], ["state", "name"]);
    expect(transfer.state).toBe("done");

    // 4. Inventory adjustment: correct main stock count to 80 (same public
    // method the UI's "Counted Quantity" + "Apply" would call)
    const [mainQuant] = await client.searchRead(
      "stock.quant",
      [
        ["product_id", "=", productId],
        ["location_id", "=", stockLocationId],
      ],
      ["id"]
    );
    await client.write("stock.quant", [mainQuant.id], { inventory_quantity: 80 });
    await client.callButton("stock.quant", [mainQuant.id], "action_apply_inventory");

    // 5. Reserve and deliver 20 units via a confirmed sales order
    const orderId = await client.create("sale.order", {
      partner_id: customer.id,
      order_line: [[0, 0, { product_id: productId, product_uom_qty: 20 }]],
    });
    await client.callButton("sale.order", [orderId], "action_confirm");
    const [order] = await client.searchRead("sale.order", [["id", "=", orderId]], ["picking_ids"]);
    const deliveryId = order.picking_ids[0];
    await client.callButton("stock.picking", [deliveryId], "button_validate");
    const [delivery] = await client.searchRead("stock.picking", [["id", "=", deliveryId]], ["state"]);
    expect(delivery.state).toBe("done");

    // 6. Verify on-hand quantities via the API -- sum across quant rows per
    // location rather than assuming a single row, matching the DB
    // validators' fix for the same real multi-quant-row behavior.
    const mainQuants = await client.searchRead<{ quantity: number }>(
      "stock.quant",
      [
        ["product_id", "=", productId],
        ["location_id", "=", stockLocationId],
      ],
      ["quantity"]
    );
    const mainQuantity = mainQuants.reduce((sum, q) => sum + q.quantity, 0);
    expect(mainQuantity).toBeCloseTo(60, 2); // 100 received - 30 transferred, adjusted to 80, -20 delivered

    const shelfQuants = await client.searchRead<{ quantity: number }>(
      "stock.quant",
      [
        ["product_id", "=", productId],
        ["location_id", "=", shelfLocation.id],
      ],
      ["quantity"]
    );
    const shelfQuantity = shelfQuants.reduce((sum, q) => sum + q.quantity, 0);
    expect(shelfQuantity).toBeCloseTo(30, 2);
  });
});
