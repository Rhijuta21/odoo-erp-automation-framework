import { test, expect } from "@playwright/test";
import { OdooJsonRpcClient } from "../src/odooJsonRpcClient";

const DB = process.env.ODOO_DB ?? "odoo_qa";
const CUSTOMER_EMAIL = "qa.customer.one@example.test";
const PRODUCT_CODE = "QA-WIDGET-STD";

test.describe("Return-to-Refund @api", () => {
  test("delivered order is returned and refunded via a credit note, driven by the JSON-RPC API alone", async ({
    request,
  }) => {
    const client = new OdooJsonRpcClient(request, DB);
    await client.authenticate("qa.business.admin@example.test", "QaTest@12345");

    const [customer] = await client.searchRead("res.partner", [["email", "=", CUSTOMER_EMAIL]], ["id"]);
    const [product] = await client.searchRead(
      "product.product",
      [["default_code", "=", PRODUCT_CODE]],
      ["id", "uom_id"]
    );
    expect(customer, "seeded customer must exist").toBeTruthy();
    expect(product, "seeded product must exist").toBeTruthy();

    // 1. Quotation with a line, confirmed into a sales order
    const orderId = await client.create("sale.order", {
      partner_id: customer.id,
      order_line: [[0, 0, { product_id: product.id, product_uom_qty: 5 }]],
    });
    await client.callButton("sale.order", [orderId], "action_confirm");
    const [order] = await client.searchRead(
      "sale.order",
      [["id", "=", orderId]],
      ["state", "name", "picking_ids"]
    );
    expect(order.state).toBe("sale");

    // 2. Validate the delivery created by order confirmation
    const deliveryId = order.picking_ids[0];
    await client.callButton("stock.picking", [deliveryId], "button_validate");
    const [delivery] = await client.searchRead(
      "stock.picking",
      [["id", "=", deliveryId]],
      ["state", "name", "location_id", "location_dest_id", "picking_type_id"]
    );
    expect(delivery.state).toBe("done");

    // 3. Return the full delivered quantity. No public, non-deprecated
    // "return" method or wizard model exists on this Odoo build for RPC
    // use (the classic stock.return.picking wizard model is gone) -- build
    // the return picking the same way that wizard would: swap the
    // delivery's locations, point it at the same warehouse's incoming
    // picking type, and link it back via origin, matching the convention
    // the UI's own "Return" button produces ("Return of <delivery name>").
    const [deliveryType] = await client.searchRead(
      "stock.picking.type",
      [["id", "=", delivery.picking_type_id[0]]],
      ["warehouse_id"]
    );
    const [returnType] = await client.searchRead(
      "stock.picking.type",
      [
        ["warehouse_id", "=", deliveryType.warehouse_id[0]],
        ["code", "=", "incoming"],
      ],
      ["id"]
    );
    const returnId = await client.create("stock.picking", {
      picking_type_id: returnType.id,
      location_id: delivery.location_dest_id[0],
      location_dest_id: delivery.location_id[0],
      origin: `Return of ${delivery.name}`,
      move_ids: [[0, 0, { product_id: product.id, product_uom_qty: 5, uom_id: product.uom_id[0] }]],
    });
    await client.callButton("stock.picking", [returnId], "action_confirm");
    await client.callButton("stock.picking", [returnId], "action_assign");
    await client.callButton("stock.picking", [returnId], "button_validate");
    const [returnPicking] = await client.searchRead("stock.picking", [["id", "=", returnId]], ["state"]);
    expect(returnPicking.state).toBe("done");

    // 4. Create and post the customer invoice
    const invoiceContext = { active_model: "sale.order", active_ids: [orderId] };
    const wizardId = await client.create(
      "sale.advance.payment.inv",
      { advance_payment_method: "delivered" },
      invoiceContext
    );
    await client.call("sale.advance.payment.inv", "create_invoices", [[wizardId]], { context: invoiceContext });
    const [{ invoice_ids: orderInvoiceIds }] = await client.searchRead(
      "sale.order",
      [["id", "=", orderId]],
      ["invoice_ids"]
    );
    const invoiceId = orderInvoiceIds[0];
    await client.callButton("account.move", [invoiceId], "action_post");
    const [invoice] = await client.searchRead(
      "account.move",
      [["id", "=", invoiceId]],
      ["state", "amount_total"]
    );
    expect(invoice.state).toBe("posted");

    // 5. Refund via a credit note -- the same public method the UI's
    // "Credit Note" -> "Reverse" action calls.
    // journal_id is required but isn't filled by create()'s default_get in
    // this version (it's an onchange-computed field, not a true default) --
    // pass through the invoice's own journal, same as the wizard's UI form
    // would show pre-selected.
    const reversalContext = { active_model: "account.move", active_ids: [invoiceId] };
    const [invoiceJournal] = await client.searchRead("account.move", [["id", "=", invoiceId]], ["journal_id"]);
    const reverseWizardId = await client.create(
      "account.move.reversal",
      { move_ids: [[6, 0, [invoiceId]]], journal_id: invoiceJournal.journal_id[0] },
      reversalContext
    );
    const reverseResult = await client.call<any>(
      "account.move.reversal",
      "reverse_moves",
      [[reverseWizardId]],
      { context: reversalContext }
    );
    const creditNoteId: number = reverseResult.res_id ?? reverseResult.domain?.[0]?.[2]?.[0];
    expect(creditNoteId, `reverse_moves result should yield a credit note id: ${JSON.stringify(reverseResult)}`).toBeTruthy();
    await client.callButton("account.move", [creditNoteId], "action_post");
    const [creditNote] = await client.searchRead(
      "account.move",
      [["id", "=", creditNoteId]],
      ["state", "move_type", "reversed_entry_id", "amount_total"]
    );
    expect(creditNote.state).toBe("posted");
    expect(creditNote.move_type).toBe("out_refund");
    expect(creditNote.reversed_entry_id[0]).toBe(invoiceId);
    expect(Number(creditNote.amount_total)).toBe(Number(invoice.amount_total));

    const [paidInvoice] = await client.searchRead("account.move", [["id", "=", invoiceId]], ["payment_state"]);
    expect(paidInvoice.payment_state).toBe("reversed");
  });
});
