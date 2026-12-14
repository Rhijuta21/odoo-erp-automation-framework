import { test, expect, request } from "@playwright/test";
import { OdooJsonRpcClient } from "../src/odooJsonRpcClient";

const DB = process.env.ODOO_DB ?? "odoo_qa";
const BASE_URL = process.env.ODOO_BASE_URL ?? "http://localhost:8069";
const VENDOR_EMAIL = "qa.vendor.one@example.test";
const PRODUCT_STANDARD = "QA-WIDGET-STD";
const PRODUCT_PREMIUM = "QA-WIDGET-PRM";

test.describe("Approval Workflow @api", () => {
  test("purchase orders above the approval threshold require a second user to approve them, via the JSON-RPC API alone", async () => {
    // Two independent APIRequestContexts (separate cookie jars): the
    // requester (Purchase/User only) cannot self-approve, so a second,
    // genuinely different session (Purchase/Administrator) is needed to
    // prove the gate is actually enforced server-side, not just hidden
    // in the UI.
    const requesterContext = await request.newContext({ baseURL: BASE_URL });
    const approverContext = await request.newContext({ baseURL: BASE_URL });

    try {
      const requesterClient = new OdooJsonRpcClient(requesterContext, DB);
      await requesterClient.authenticate("qa.purchase.requester@example.test", "QaTest@12345");

      const approverClient = new OdooJsonRpcClient(approverContext, DB);
      await approverClient.authenticate("qa.business.admin@example.test", "QaTest@12345");

      const [vendor] = await requesterClient.searchRead("res.partner", [["email", "=", VENDOR_EMAIL]], ["id"]);
      const [standardProduct] = await requesterClient.searchRead(
        "product.product",
        [["default_code", "=", PRODUCT_STANDARD]],
        ["id"]
      );
      const [premiumProduct] = await requesterClient.searchRead(
        "product.product",
        [["default_code", "=", PRODUCT_PREMIUM]],
        ["id"]
      );
      expect(vendor, "seeded vendor must exist").toBeTruthy();
      expect(standardProduct, "seeded standard product must exist").toBeTruthy();
      expect(premiumProduct, "seeded premium product must exist").toBeTruthy();

      // 1. Requester confirms an order well under the $500 threshold --
      // it should go straight to "purchase", no approval needed.
      const belowThresholdId = await requesterClient.create("purchase.order", {
        partner_id: vendor.id,
        order_line: [[0, 0, { product_id: standardProduct.id, product_qty: 2, price_unit: 50 }]],
      });
      await requesterClient.callButton("purchase.order", [belowThresholdId], "button_confirm");
      const [belowThresholdOrder] = await requesterClient.searchRead(
        "purchase.order",
        [["id", "=", belowThresholdId]],
        ["name", "state", "amount_total"]
      );
      expect(belowThresholdOrder.state).toBe("purchase");

      // 2. Requester confirms an order well over the threshold -- it
      // should land in "to approve", not "purchase".
      const aboveThresholdId = await requesterClient.create("purchase.order", {
        partner_id: vendor.id,
        order_line: [[0, 0, { product_id: premiumProduct.id, product_qty: 10, price_unit: 150 }]],
      });
      await requesterClient.callButton("purchase.order", [aboveThresholdId], "button_confirm");
      const [aboveThresholdOrder] = await requesterClient.searchRead(
        "purchase.order",
        [["id", "=", aboveThresholdId]],
        ["name", "state", "amount_total"]
      );
      expect(aboveThresholdOrder.state).toBe("to approve");

      // 3. The requester's own session cannot approve it. button_approve
      // doesn't raise an AccessError for an unauthorized caller -- it
      // just silently no-ops -- so the real assertion is that the state
      // genuinely never moves, not that the call throws.
      await requesterClient.callButton("purchase.order", [aboveThresholdId], "button_approve");
      const [stillHeld] = await requesterClient.searchRead(
        "purchase.order",
        [["id", "=", aboveThresholdId]],
        ["state"]
      );
      expect(stillHeld.state, "a Purchase/User session's button_approve call should not move the order on").toBe(
        "to approve"
      );

      // 4. The approver (Purchase/Administrator) session can.
      await approverClient.callButton("purchase.order", [aboveThresholdId], "button_approve");
      const [approvedOrder] = await approverClient.searchRead(
        "purchase.order",
        [["id", "=", aboveThresholdId]],
        ["state"]
      );
      expect(approvedOrder.state).toBe("purchase");
    } finally {
      await requesterContext.dispose();
      await approverContext.dispose();
    }
  });
});
