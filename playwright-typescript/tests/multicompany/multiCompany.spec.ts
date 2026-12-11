import { test, expect } from "../../fixtures/pageFixtures";
import { TestData } from "../../config/testData";
import { createDbClient } from "../../config/dbClient";
import { LoginPage } from "../../pages/common/LoginPage";
import { HomePage } from "../../pages/common/HomePage";
import { QuotationPage } from "../../pages/sales/QuotationPage";
import { validateOrderCompany, validateDeliveryWarehouseCompany } from "../../config/multiCompanyDbValidator";

const db = process.env.ODOO_DB ?? "odoo_qa";

/** Creates its own logged-in page for a persona rather than using the
 * shared fixtures, since this workflow needs two independent sessions
 * (one per company) open side by side to prove isolation between them. */
async function loginAndCreateOrder(browser: import("@playwright/test").Browser, login: string, productQty: number) {
  const context = await browser.newContext({ baseURL: process.env.ODOO_BASE_URL ?? "http://localhost:8069" });
  const page = await context.newPage();
  const loginPage = new LoginPage(page);
  await loginPage.open(`/web/login?db=${db}`);
  await loginPage.loginAs(login, TestData.defaultPassword);
  await new HomePage(page).waitUntilLoaded();

  const quotationPage = new QuotationPage(page);
  await quotationPage.openNewQuotation();
  await quotationPage.selectCustomer(TestData.customers.customerOne);
  await quotationPage.addOrderLine(TestData.products.widgetStandard, productQty);
  await quotationPage.save();
  await quotationPage.confirmOrder();
  const orderReference = await quotationPage.getOrderReference();

  return { context, page, orderReference };
}

/** Searches the Sales list for a given order reference and returns how
 * many rows matched -- the UI-level view of whether this session's
 * company scope can see the record at all. */
async function canSeeOrderInList(page: import("@playwright/test").Page, orderReference: string): Promise<boolean> {
  await page.goto("/odoo/sales");
  await page.getByPlaceholder(/Search/i).first().fill(orderReference);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(1000);
  return (await page.locator(".o_data_row").count()) > 0;
}

test.describe("Multi-Company @e2e", () => {
  test("orders are scoped to their own company and invisible across the company boundary", async ({ browser }) => {
    let primeOrderRef = "";
    let primeContext: import("@playwright/test").BrowserContext | undefined;
    let secondaryOrderRef = "";
    let secondaryContext: import("@playwright/test").BrowserContext | undefined;

    try {
      await test.step("QA Business Admin creates and confirms an order for QA Prime Inc", async () => {
        const result = await loginAndCreateOrder(browser, TestData.users.businessAdmin, 3);
        primeContext = result.context;
        primeOrderRef = result.orderReference;
      });

      await test.step("QA Company2 User creates and confirms an order for QA Secondary Ltd", async () => {
        const result = await loginAndCreateOrder(browser, TestData.users.company2User, 2);
        secondaryContext = result.context;
        secondaryOrderRef = result.orderReference;
      });

      await test.step("QA Prime Inc's order is invisible to the Company2 session", async () => {
        const visible = await canSeeOrderInList(secondaryContext!.pages()[0], primeOrderRef);
        expect(visible, `${primeOrderRef} (QA Prime Inc) should not be visible to a QA Secondary Ltd session`).toBe(
          false
        );
      });

      await test.step("QA Secondary Ltd's order is invisible to the Business Admin session", async () => {
        const visible = await canSeeOrderInList(primeContext!.pages()[0], secondaryOrderRef);
        expect(
          visible,
          `${secondaryOrderRef} (QA Secondary Ltd) should not be visible to a QA Prime Inc session`
        ).toBe(false);
      });

      await test.step("Validate database consistency (company scoping)", async () => {
        const client = createDbClient();
        await client.connect();
        try {
          await validateOrderCompany(client, primeOrderRef, "QA Prime Inc");
          await validateOrderCompany(client, secondaryOrderRef, "QA Secondary Ltd");
          await validateDeliveryWarehouseCompany(client, primeOrderRef, "WH1");
          await validateDeliveryWarehouseCompany(client, secondaryOrderRef, "WH2");
        } finally {
          await client.end();
        }
      });
    } finally {
      await primeContext?.close();
      await secondaryContext?.close();
    }
  });
});
