import { test, expect } from "../../fixtures/pageFixtures";
import { TestData } from "../../config/testData";

const db = process.env.ODOO_DB ?? "odoo_qa";

test.describe("Lead-to-Cash @e2e", () => {
  // Uses the admin account rather than a role-scoped seeded user: this test
  // proves the end-to-end business flow works, not access-control boundaries
  // (those are covered separately by permission-scenario tests).
  test.beforeEach(async ({ loginPage, homePage }) => {
    await loginPage.open(`/web/login?db=${db}`);
    await loginPage.loginAs("admin", "admin_dev_pw");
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

    await test.step("Create quotation, add product, confirm order", async () => {
      await quotationPage.openNewQuotation();
      await quotationPage.selectCustomer(TestData.customers.customerOne);
      await quotationPage.addOrderLine(TestData.products.widgetStandard, 3);
      await quotationPage.save();
      await quotationPage.confirmOrder();
      await expect(page.locator('.o_field_widget[name="state"]')).toBeVisible();
    });

    await test.step("Validate delivery", async () => {
      await deliveryPage.openFromSmartButton(page);
      await deliveryPage.validate();
      await deliveryPage.goToSourceDocument();
    });

    await test.step("Create and post invoice, register payment", async () => {
      await quotationPage.createInvoice();
      await invoicePage.post();
      await invoicePage.registerPayment();

      const paymentState = await invoicePage.getPaymentState();
      expect(paymentState.toLowerCase()).toContain("paid");
    });
  });
});
