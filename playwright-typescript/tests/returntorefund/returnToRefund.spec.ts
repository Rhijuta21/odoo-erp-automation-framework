import { test, expect } from "../../fixtures/pageFixtures";
import { TestData } from "../../config/testData";
import { createDbClient } from "../../config/dbClient";
import {
  validateDeliveryDone,
  validateReturnDone,
  validateInvoicePostedAndReversed,
  validateCreditNotePosted,
} from "../../config/returnToRefundDbValidator";

const db = process.env.ODOO_DB ?? "odoo_qa";

test.describe("Return-to-Refund @e2e", () => {
  // This workflow chains more steps than the others (deliver, return,
  // invoice, credit note) and comfortably exceeds the default 60s budget.
  test.setTimeout(120_000);

  test.beforeEach(async ({ loginPage, homePage }) => {
    await loginPage.open(`/web/login?db=${db}`);
    await loginPage.loginAs(TestData.users.businessAdmin, TestData.defaultPassword);
    await homePage.waitUntilLoaded();
  });

  test("delivered order is returned and refunded via a credit note", async ({
    page,
    quotationPage,
    deliveryPage,
    invoicePage,
  }) => {
    let orderReference = "";
    await test.step("Create quotation, add product, confirm order", async () => {
      await quotationPage.openNewQuotation();
      await quotationPage.selectCustomer(TestData.customers.customerOne);
      await quotationPage.addOrderLine(TestData.products.widgetStandard, 5);
      await quotationPage.save();
      await quotationPage.confirmOrder();
      await expect(page.locator('.o_field_widget[name="state"]')).toBeVisible();
      orderReference = await quotationPage.getOrderReference();
    });

    await test.step("Validate delivery", async () => {
      await deliveryPage.openFromSmartButton(page);
      await deliveryPage.validate();
    });

    let deliveryReference = "";
    await test.step("Customer returns all 5 units", async () => {
      deliveryReference = await deliveryPage.getReference();
      await deliveryPage.startReturn();
      await deliveryPage.validate();
    });

    let invoiceReference = "";
    await test.step("Create and post the customer invoice", async () => {
      await quotationPage.reopen(orderReference);
      await quotationPage.createInvoice();
      await invoicePage.post();
      invoiceReference = await invoicePage.getReference();
    });

    let creditNoteReference = "";
    await test.step("Refund via a credit note (Reverse)", async () => {
      await invoicePage.createCreditNote();
      creditNoteReference = await invoicePage.getReference();
      const paymentState = await invoicePage.getPaymentState();
      expect(paymentState.toLowerCase()).toContain("paid");
    });

    await test.step("Validate database consistency (stock/accounting)", async () => {
      const client = createDbClient();
      await client.connect();
      try {
        const delivery = await validateDeliveryDone(client, orderReference);
        expect(delivery.state).toBe("done");
        expect(delivery.name).toBe(deliveryReference);

        const returnPicking = await validateReturnDone(client, deliveryReference);
        expect(returnPicking.state).toBe("done");

        const invoice = await validateInvoicePostedAndReversed(client, orderReference);
        expect(invoice.state).toBe("posted");
        expect(invoice.name).toBe(invoiceReference);
        expect(invoice.payment_state).toBe("reversed");

        const creditNote = await validateCreditNotePosted(client, invoice.id);
        expect(creditNote.state).toBe("posted");
        expect(creditNote.name).toBe(creditNoteReference);
        expect(Number(creditNote.amount_total)).toBe(Number(invoice.amount_total));
      } finally {
        await client.end();
      }
    });
  });
});
