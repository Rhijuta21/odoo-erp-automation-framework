import { test, expect } from "../../fixtures/pageFixtures";
import { TestData } from "../../config/testData";
import { createDbClient } from "../../config/dbClient";
import { validateFullChain } from "../../config/procureToPayDbValidator";

const db = process.env.ODOO_DB ?? "odoo_qa";

test.describe("Procure-to-Pay @e2e", () => {
  // Uses the dedicated QA Business Admin persona for the same reason as
  // the Lead-to-Cash happy-path test: proves the business flow, not
  // access-control boundaries, without admin's company-crossover issues.
  test.beforeEach(async ({ loginPage, homePage }) => {
    await loginPage.open(`/web/login?db=${db}`);
    await loginPage.loginAs(TestData.users.businessAdmin, TestData.defaultPassword);
    await homePage.waitUntilLoaded();
  });

  test("RFQ converts through confirmed PO, receipt, vendor bill and payment", async ({
    page,
    purchaseOrderPage,
    deliveryPage,
    invoicePage,
  }) => {
    let orderReference = "";

    await test.step("Create RFQ, add product, confirm into purchase order", async () => {
      await purchaseOrderPage.openNewRfq();
      await purchaseOrderPage.selectVendor(TestData.vendors.vendorOne);
      await purchaseOrderPage.addOrderLine(TestData.products.widgetStandard, 5, 50);
      await purchaseOrderPage.confirmOrder();
      await expect(page.locator('.o_field_widget[name="state"]')).toBeVisible();
      orderReference = await purchaseOrderPage.getOrderReference();
    });

    await test.step("Receive products and validate inventory", async () => {
      await purchaseOrderPage.openReceiptSmartButton();
      await deliveryPage.validate();
    });

    await test.step("Create and post vendor bill, register payment", async () => {
      await purchaseOrderPage.createBillViaAction(orderReference);
      await purchaseOrderPage.reopen(orderReference);
      await purchaseOrderPage.openVendorBillSmartButton();
      await invoicePage.post();
      await invoicePage.registerPayment();

      const paymentState = await invoicePage.getPaymentState();
      expect(paymentState.toLowerCase()).toContain("paid");
    });

    await test.step("Validate database consistency (purchase/stock/accounting)", async () => {
      const client = createDbClient();
      await client.connect();
      try {
        const report = await validateFullChain(client, orderReference);
        expect(report.purchaseOrder.state).toBe("purchase");
        expect(report.stockPicking.state).toBe("done");
        expect(report.accountMove.state).toBe("posted");
        expect(["paid", "in_payment"]).toContain(report.accountMove.payment_state);
        expect(["paid", "reconciled"]).toContain(report.accountPayment.state);
      } finally {
        await client.end();
      }
    });
  });
});
