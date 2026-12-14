import { test, expect } from "../../fixtures/pageFixtures";
import { TestData } from "../../config/testData";
import { createDbClient } from "../../config/dbClient";
import {
  validateOnHandQuantity,
  validateTransferDone,
  validateValuationEntryPosted,
} from "../../config/inventoryDbValidator";

const db = process.env.ODOO_DB ?? "odoo_qa";

test.describe("Inventory Management @e2e", () => {
  test.beforeEach(async ({ loginPage, homePage }) => {
    await loginPage.open(`/web/login?db=${db}`);
    await loginPage.loginAs(TestData.users.businessAdmin, TestData.defaultPassword);
    await homePage.waitUntilLoaded();
  });

  test("product flows through receipt, internal transfer, count adjustment, reservation and delivery", async ({
    page,
    productPage,
    transferPage,
    inventoryAdjustmentPage,
    quotationPage,
    deliveryPage,
  }) => {
    const productCode = `QA-INV-${Date.now()}`;
    const productName = `QA Inventory Test Widget ${Date.now()}`;

    await test.step("Create storable product with category and cost (costing method lives on the category)", async () => {
      await productPage.openNewProduct();
      await productPage.createStorableProduct(productName, productCode, "QA Storable Goods", 20);
      await expect(page.locator(".o_field_widget[name='is_storable'] input")).toBeChecked();
    });

    await test.step("Receive stock (Receipt, 100 units)", async () => {
      await transferPage.openOperationType("Receipts");
      await transferPage.createNew();
      await transferPage.addProductLine(productCode, 100);
      await deliveryPage.validate();
    });

    let internalTransferReference = "";
    await test.step("Internal transfer to QA Shelf A (30 units)", async () => {
      await transferPage.openOperationType("Internal Transfers");
      await transferPage.createNew();
      await transferPage.addProductLine(productCode, 30);
      // Setting the destination before adding the product line gets
      // silently reverted to the operation type's default (WH1/Stock) by
      // the line's own onchange -- set it last, right before validating.
      await transferPage.setDestinationLocation("QA Shelf A");
      await deliveryPage.validate();
      internalTransferReference = await transferPage.getReference();
    });

    await test.step("Inventory adjustment: correct main stock count to 80", async () => {
      await inventoryAdjustmentPage.setCountedQuantity(productCode, "WH1/Stock", 80);
    });

    await test.step("Reserve and deliver 20 units via a sales order", async () => {
      await quotationPage.openNewQuotation();
      await quotationPage.selectCustomer(TestData.customers.customerOne);
      await quotationPage.addOrderLine(productCode, 20);
      await quotationPage.save();
      await quotationPage.confirmOrder();
      await expect(page.locator('.o_field_widget[name="state"]')).toBeVisible();
      await deliveryPage.openFromSmartButton(page);
      await deliveryPage.validate();
      // The Validate click resolves before the backend finishes committing
      // the resulting stock move/quant updates; querying the DB
      // immediately after can observe a transient pre-commit state.
      await page.waitForTimeout(5000);
    });

    await test.step("Validate stock quantities and inventory valuation in the database", async () => {
      const client = createDbClient();
      await client.connect();
      try {
        // WH1/Stock: 100 received - 30 transferred out = 70, adjusted to 80, then -20 delivered = 60
        await validateOnHandQuantity(client, productCode, "WH1/Stock", 60);
        // 30 transferred into QA Shelf A, untouched since
        await validateOnHandQuantity(client, productCode, "WH1/Stock/QA Shelf A", 30);
        const transfer = await validateTransferDone(client, internalTransferReference);
        expect(transfer.state).toBe("done");
        const valuationLine = await validateValuationEntryPosted(client, productCode);
        expect(valuationLine.state).toBe("done");
        expect(Number(valuationLine.value)).not.toBe(0);
      } finally {
        await client.end();
      }
    });
  });
});
