import { test, expect } from "../../fixtures/pageFixtures";
import { TestData } from "../../config/testData";
import { createDbClient } from "../../config/dbClient";
import { LoginPage } from "../../pages/common/LoginPage";
import { HomePage } from "../../pages/common/HomePage";
import { PurchaseOrderPage } from "../../pages/purchase/PurchaseOrderPage";
import { validatePurchaseOrderState } from "../../config/approvalWorkflowDbValidator";

const db = process.env.ODOO_DB ?? "odoo_qa";

async function loginAs(browser: import("@playwright/test").Browser, login: string) {
  const context = await browser.newContext({ baseURL: process.env.ODOO_BASE_URL ?? "http://localhost:8069" });
  const page = await context.newPage();
  const loginPage = new LoginPage(page);
  await loginPage.open(`/web/login?db=${db}`);
  await loginPage.loginAs(login, TestData.defaultPassword);
  await new HomePage(page).waitUntilLoaded();
  return { context, page };
}

test.describe("Approval Workflow @e2e", () => {
  // Two separate login sessions plus two full RFQ-to-order flows comfortably
  // exceed the default 60s budget.
  test.setTimeout(120_000);

  test("purchase orders above the approval threshold require a second user to approve them", async ({
    browser,
  }) => {
    let requesterContext: import("@playwright/test").BrowserContext | undefined;
    let approverContext: import("@playwright/test").BrowserContext | undefined;

    try {
      let belowThresholdRef = "";
      let aboveThresholdRef = "";

      await test.step("Requester: an order below the threshold confirms straight through, no approval needed", async () => {
        const { context, page } = await loginAs(browser, TestData.users.purchaseRequester);
        requesterContext = context;

        const poPage = new PurchaseOrderPage(page);
        await poPage.openNewRfq();
        await poPage.selectVendor(TestData.vendors.vendorOne);
        await poPage.addOrderLine(TestData.products.widgetStandard, 2, 50); // $100, well under $500
        await page.waitForTimeout(500);
        await poPage.confirmOrder();
        await expect(page.locator('.o_field_widget[name="state"]')).toBeVisible();
        belowThresholdRef = await poPage.getOrderReference();
        await poPage.waitForState("Purchase Order");
      });

      await test.step("Requester: an order above the threshold lands in To Approve, with no way to self-approve", async () => {
        const page = requesterContext!.pages()[0];
        const poPage = new PurchaseOrderPage(page);
        await poPage.openNewRfq();
        await poPage.selectVendor(TestData.vendors.vendorOne);
        await poPage.addOrderLine(TestData.products.widgetPremium, 10, 150); // $1500, over $500
        await page.waitForTimeout(500);
        await poPage.confirmOrder();
        await expect(page.locator('.o_field_widget[name="state"]')).toBeVisible();
        aboveThresholdRef = await poPage.getOrderReference();
        await poPage.waitForState("To Approve");

        const approveButtonVisible = await page
          .getByRole("button", { name: "Approve Order" })
          .isVisible()
          .catch(() => false);
        expect(approveButtonVisible, "requester (Purchase/User) should not see an Approve Order button").toBe(false);
      });

      await test.step("A user with Purchase approval rights approves the held order", async () => {
        const { context, page } = await loginAs(browser, TestData.users.businessAdmin);
        approverContext = context;

        const poPage = new PurchaseOrderPage(page);
        await poPage.reopen(aboveThresholdRef);
        await poPage.waitForState("To Approve");
        await poPage.approveOrder();
        await expect(page.locator('.o_field_widget[name="state"]')).toBeVisible();
        await poPage.waitForState("Purchase Order");
      });

      await test.step("Validate database consistency (purchase order states)", async () => {
        const client = createDbClient();
        await client.connect();
        try {
          await validatePurchaseOrderState(client, belowThresholdRef, "purchase");
          await validatePurchaseOrderState(client, aboveThresholdRef, "purchase");
        } finally {
          await client.end();
        }
      });
    } finally {
      await requesterContext?.close();
      await approverContext?.close();
    }
  });
});
