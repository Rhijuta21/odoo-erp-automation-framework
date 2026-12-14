import { test, expect, request } from "@playwright/test";
import { OdooJsonRpcClient } from "../src/odooJsonRpcClient";

const DB = process.env.ODOO_DB ?? "odoo_qa";
const BASE_URL = process.env.ODOO_BASE_URL ?? "http://localhost:8069";
const CUSTOMER_EMAIL = "qa.customer.one@example.test";
const PRODUCT_CODE = "QA-WIDGET-STD";

test.describe("Multi-Company @api", () => {
  test("orders are scoped to their own company and invisible across the company boundary via the JSON-RPC API alone", async () => {
    // Two independent APIRequestContexts (separate cookie jars) rather
    // than the shared `request` fixture -- authenticating twice on one
    // shared context would just overwrite the first session's cookie,
    // making it impossible to prove isolation between the two sessions.
    const primeContext = await request.newContext({ baseURL: BASE_URL });
    const secondaryContext = await request.newContext({ baseURL: BASE_URL });

    try {
      const primeClient = new OdooJsonRpcClient(primeContext, DB);
      await primeClient.authenticate("qa.business.admin@example.test", "QaTest@12345");

      const secondaryClient = new OdooJsonRpcClient(secondaryContext, DB);
      await secondaryClient.authenticate("qa.company2.user@example.test", "QaTest@12345");

      const [customer] = await primeClient.searchRead("res.partner", [["email", "=", CUSTOMER_EMAIL]], ["id"]);
      const [product] = await primeClient.searchRead(
        "product.product",
        [["default_code", "=", PRODUCT_CODE]],
        ["id"]
      );
      expect(customer, "seeded customer must exist").toBeTruthy();
      expect(product, "seeded product must exist").toBeTruthy();

      // 1. QA Business Admin confirms an order for QA Prime Inc
      const primeOrderId = await primeClient.create("sale.order", {
        partner_id: customer.id,
        order_line: [[0, 0, { product_id: product.id, product_uom_qty: 3 }]],
      });
      await primeClient.callButton("sale.order", [primeOrderId], "action_confirm");
      const [primeOrder] = await primeClient.searchRead(
        "sale.order",
        [["id", "=", primeOrderId]],
        ["name", "company_id", "state"]
      );
      expect(primeOrder.company_id[1]).toBe("QA Prime Inc");
      expect(primeOrder.state).toBe("sale");

      // 2. QA Company2 User confirms an order for QA Secondary Ltd
      const secondaryOrderId = await secondaryClient.create("sale.order", {
        partner_id: customer.id,
        order_line: [[0, 0, { product_id: product.id, product_uom_qty: 2 }]],
      });
      await secondaryClient.callButton("sale.order", [secondaryOrderId], "action_confirm");
      const [secondaryOrder] = await secondaryClient.searchRead(
        "sale.order",
        [["id", "=", secondaryOrderId]],
        ["name", "company_id", "state"]
      );
      expect(secondaryOrder.company_id[1]).toBe("QA Secondary Ltd");
      expect(secondaryOrder.state).toBe("sale");

      // 3. Cross-check isolation: each session's search for the other
      // company's order must come back empty, proving the record rule
      // actually filters results rather than just rejecting direct access.
      const primeSeesSecondary = await primeClient.searchRead(
        "sale.order",
        [["id", "=", secondaryOrderId]],
        ["id"]
      );
      expect(primeSeesSecondary, `QA Prime Inc session should not see ${secondaryOrder.name}`).toEqual([]);

      const secondarySeesPrime = await secondaryClient.searchRead(
        "sale.order",
        [["id", "=", primeOrderId]],
        ["id"]
      );
      expect(secondarySeesPrime, `QA Secondary Ltd session should not see ${primeOrder.name}`).toEqual([]);
    } finally {
      await primeContext.dispose();
      await secondaryContext.dispose();
    }
  });
});
