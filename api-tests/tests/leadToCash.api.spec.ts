import { test, expect } from "@playwright/test";
import { OdooJsonRpcClient } from "../src/odooJsonRpcClient";

const DB = process.env.ODOO_DB ?? "odoo_qa";
const CUSTOMER_EMAIL = "qa.customer.one@example.test";
const PRODUCT_CODE = "QA-WIDGET-STD";
const COMPANY_NAME = "QA Prime Inc";

test.describe("Lead-to-Cash @api", () => {
  test("full chain is drivable and consistent via the JSON-RPC API alone", async ({ request }) => {
    const client = new OdooJsonRpcClient(request, DB);
    await client.authenticate("admin", "admin_dev_pw");

    const [customer] = await client.searchRead("res.partner", [["email", "=", CUSTOMER_EMAIL]], ["id"]);
    const [company] = await client.searchRead("res.company", [["name", "=", COMPANY_NAME]], ["id"]);
    const [product] = await client.searchRead(
      "product.product",
      [["default_code", "=", PRODUCT_CODE]],
      ["id"]
    );
    expect(customer, "seeded customer must exist").toBeTruthy();
    expect(company, "seeded company must exist").toBeTruthy();
    expect(product, "seeded product must exist").toBeTruthy();

    // 1. CRM lead -> opportunity
    const leadId = await client.create("crm.lead", {
      name: "QA API Lead-to-Cash Opportunity",
      partner_id: customer.id,
      type: "lead",
    });
    await client.write("crm.lead", [leadId], { type: "opportunity" });
    const [lead] = await client.searchRead("crm.lead", [["id", "=", leadId]], ["type"]);
    expect(lead.type).toBe("opportunity");

    // 2. Quotation with a line, confirmed into a sales order
    const orderId = await client.create("sale.order", {
      partner_id: customer.id,
      company_id: company.id,
      order_line: [[0, 0, { product_id: product.id, product_uom_qty: 2 }]],
    });
    await client.callButton("sale.order", [orderId], "action_confirm");
    const [order] = await client.searchRead(
      "sale.order",
      [["id", "=", orderId]],
      ["state", "name", "picking_ids"]
    );
    expect(order.state).toBe("sale");

    // 3. Validate the delivery created by order confirmation
    const pickingId = order.picking_ids[0];
    await client.callButton("stock.picking", [pickingId], "button_validate");
    const [picking] = await client.searchRead("stock.picking", [["id", "=", pickingId]], ["state"]);
    expect(picking.state).toBe("done");

    // 4. Create and post the customer invoice, via the same wizard the UI
    // "Create Invoice" dialog uses (sale.order._create_invoices is private
    // and blocked from RPC by Odoo's security model).
    const invoiceContext = { active_model: "sale.order", active_ids: [orderId] };
    const wizardId = await client.create(
      "sale.advance.payment.inv",
      { advance_payment_method: "delivered" },
      invoiceContext
    );
    await client.call("sale.advance.payment.inv", "create_invoices", [[wizardId]], {
      context: invoiceContext,
    });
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
      ["state", "payment_state", "amount_total"]
    );
    expect(invoice.state).toBe("posted");

    // 5. Register payment via the same wizard the UI "Register Payment" button uses
    const paymentContext = { active_model: "account.move", active_ids: [invoiceId] };
    const registerId = await client.create("account.payment.register", {}, paymentContext);
    await client.call("account.payment.register", "action_create_payments", [[registerId]], {
      context: paymentContext,
    });

    const [paidInvoice] = await client.searchRead(
      "account.move",
      [["id", "=", invoiceId]],
      ["payment_state"]
    );
    expect(["paid", "in_payment"]).toContain(paidInvoice.payment_state);
  });
});
