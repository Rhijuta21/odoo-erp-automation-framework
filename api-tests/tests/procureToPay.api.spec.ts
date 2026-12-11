import { test, expect } from "@playwright/test";
import { OdooJsonRpcClient } from "../src/odooJsonRpcClient";

const DB = process.env.ODOO_DB ?? "odoo_qa";
const VENDOR_EMAIL = "qa.vendor.one@example.test";
const PRODUCT_CODE = "QA-WIDGET-STD";
const COMPANY_NAME = "QA Prime Inc";

test.describe("Procure-to-Pay @api", () => {
  test("full chain is drivable and consistent via the JSON-RPC API alone", async ({ request }) => {
    const client = new OdooJsonRpcClient(request, DB);
    await client.authenticate("qa.business.admin@example.test", "QaTest@12345");

    const [vendor] = await client.searchRead("res.partner", [["email", "=", VENDOR_EMAIL]], ["id"]);
    const [company] = await client.searchRead("res.company", [["name", "=", COMPANY_NAME]], ["id"]);
    const [product] = await client.searchRead(
      "product.product",
      [["default_code", "=", PRODUCT_CODE]],
      ["id"]
    );
    expect(vendor, "seeded vendor must exist").toBeTruthy();
    expect(company, "seeded company must exist").toBeTruthy();
    expect(product, "seeded product must exist").toBeTruthy();

    // 1. RFQ with a line, confirmed into a purchase order
    const orderId = await client.create("purchase.order", {
      partner_id: vendor.id,
      company_id: company.id,
      order_line: [[0, 0, { product_id: product.id, product_qty: 4, price_unit: 40 }]],
    });
    await client.callButton("purchase.order", [orderId], "button_confirm");
    const [order] = await client.searchRead(
      "purchase.order",
      [["id", "=", orderId]],
      ["state", "name", "picking_ids"]
    );
    expect(order.state).toBe("purchase");

    // 2. Validate the receipt created by order confirmation
    const pickingId = order.picking_ids[0];
    await client.callButton("stock.picking", [pickingId], "button_validate");
    const [picking] = await client.searchRead("stock.picking", [["id", "=", pickingId]], ["state"]);
    expect(picking.state).toBe("done");

    // 3. Create the vendor bill via the same public method the UI's missing
    // "Create Bill" button would have called, then fill the required
    // Bill Date field (left empty by this path) before posting.
    await client.callButton("purchase.order", [orderId], "action_create_invoice");
    const [{ invoice_ids: billIds }] = await client.searchRead(
      "purchase.order",
      [["id", "=", orderId]],
      ["invoice_ids"]
    );
    const billId = billIds[0];
    await client.write("account.move", [billId], { invoice_date: new Date().toISOString().slice(0, 10) });
    await client.callButton("account.move", [billId], "action_post");
    const [bill] = await client.searchRead(
      "account.move",
      [["id", "=", billId]],
      ["state", "payment_state", "amount_total"]
    );
    expect(bill.state).toBe("posted");

    // 4. Register payment via the same wizard the UI "Pay" button uses
    const paymentContext = { active_model: "account.move", active_ids: [billId] };
    const registerId = await client.create("account.payment.register", {}, paymentContext);
    await client.call("account.payment.register", "action_create_payments", [[registerId]], {
      context: paymentContext,
    });

    const [paidBill] = await client.searchRead("account.move", [["id", "=", billId]], ["payment_state"]);
    expect(["paid", "in_payment"]).toContain(paidBill.payment_state);
  });
});
