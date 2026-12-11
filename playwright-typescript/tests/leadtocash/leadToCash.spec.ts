import { test, expect } from "../../fixtures/pageFixtures";
import { TestData } from "../../config/testData";
import { createDbClient } from "../../config/dbClient";
import { validateFullChain } from "../../config/leadToCashDbValidator";

const db = process.env.ODOO_DB ?? "odoo_qa";

test.describe("Lead-to-Cash @e2e", () => {
  // Uses the dedicated QA Business Admin persona (scoped to QA Prime Inc
  // from creation) rather than admin or a role-restricted seeded user:
  // this test proves the end-to-end business flow works, not
  // access-control boundaries (those are covered separately by
  // permission-scenario tests), and avoids admin's default-company /
  // chart-of-accounts crossover entirely.
  test.beforeEach(async ({ loginPage, homePage }) => {
    await loginPage.open(`/web/login?db=${db}`);
    await loginPage.loginAs(TestData.users.businessAdmin, TestData.defaultPassword);
    await homePage.waitUntilLoaded();
  });

  test("lead converts through opportunity, quotation, delivery, invoice and payment", async ({
    page,
    crmLeadPage,
    quotationPage,
    deliveryPage,
    invoicePage,
  }) => {
    await test.step("Create CRM lead and convert to opportunity", async () => {
      await crmLeadPage.openLeads();
      await crmLeadPage.createLead("QA Lead-to-Cash Opportunity", TestData.customers.customerOne);
      await crmLeadPage.convertToOpportunity();
    });

    let orderReference = "";
    await test.step("Create quotation, add product, confirm order", async () => {
      await quotationPage.openNewQuotation();
      await quotationPage.selectCustomer(TestData.customers.customerOne);
      await quotationPage.addOrderLine(TestData.products.widgetStandard, 3);
      await quotationPage.save();
      await quotationPage.confirmOrder();
      await expect(page.locator('.o_field_widget[name="state"]')).toBeVisible();
      orderReference = await quotationPage.getOrderReference();
    });

    await test.step("Validate delivery", async () => {
      await deliveryPage.openFromSmartButton(page);
      await deliveryPage.validate();
    });

    await test.step("Create and post invoice, register payment", async () => {
      await quotationPage.reopen(orderReference);
      await quotationPage.createInvoice();
      await invoicePage.post();
      await invoicePage.registerPayment();

      const paymentState = await invoicePage.getPaymentState();
      expect(paymentState.toLowerCase()).toContain("paid");
    });

    await test.step("Validate database consistency (sale/stock/accounting)", async () => {
      const client = createDbClient();
      await client.connect();
      try {
        const report = await validateFullChain(client, orderReference);
        expect(report.saleOrder.state).toBe("sale");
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
