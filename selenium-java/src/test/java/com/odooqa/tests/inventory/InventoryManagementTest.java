package com.odooqa.tests.inventory;

import com.odooqa.core.Config;
import com.odooqa.core.DbClient;
import com.odooqa.core.InventoryDbValidator;
import com.odooqa.core.TestData;
import com.odooqa.pages.common.HomePage;
import com.odooqa.pages.common.LoginPage;
import com.odooqa.pages.inventory.DeliveryPage;
import com.odooqa.pages.inventory.InventoryAdjustmentPage;
import com.odooqa.pages.inventory.ProductPage;
import com.odooqa.pages.inventory.TransferPage;
import com.odooqa.pages.sales.QuotationPage;
import com.odooqa.tests.BaseTest;
import io.qameta.allure.Description;
import io.qameta.allure.Epic;
import io.qameta.allure.Feature;
import io.qameta.allure.Step;
import org.testng.Assert;
import org.testng.annotations.Test;

@Epic("Inventory Management")
@Feature("End-to-end business workflow")
public class InventoryManagementTest extends BaseTest {

    @Test(description = "Product flows through receipt, internal transfer, count adjustment, reservation and delivery")
    @Description("Receipt -> Internal Transfer to a child location -> Inventory Adjustment -> Reserve + Deliver via a sales order -> DB-verified")
    public void inventoryManagementFullChain() throws Exception {
        LoginPage loginPage = new LoginPage(driver);
        loginPage.open(Config.baseUrl() + "/web/login?db=" + Config.database());
        HomePage homePage = loginPage.loginAs(TestData.BUSINESS_ADMIN, TestData.DEFAULT_PASSWORD);
        Assert.assertTrue(homePage.isLoaded(), "Expected Odoo main navbar after login");

        long unique = System.currentTimeMillis();
        String productCode = "QA-INV-" + unique;
        String productName = "QA Inventory Test Widget " + unique;

        createStorableProduct(productName, productCode);
        receiveStock(productCode);
        String internalTransferReference = transferToShelfA(productCode);
        adjustMainStockCount(productCode);
        reserveAndDeliver(productCode);

        validateDatabaseConsistency(productCode, internalTransferReference);
    }

    @Step("Create storable product with category and cost")
    private void createStorableProduct(String productName, String productCode) {
        ProductPage productPage = new ProductPage(driver);
        productPage.openNewProduct();
        productPage.createStorableProduct(productName, productCode, "QA Storable Goods", 20);
    }

    @Step("Receive stock (Receipt, 100 units)")
    private void receiveStock(String productCode) {
        TransferPage transferPage = new TransferPage(driver);
        transferPage.openOperationType("Receipts");
        transferPage.createNew();
        transferPage.addProductLine(productCode, 100);
        new DeliveryPage(driver).validate();
    }

    @Step("Internal transfer to QA Shelf A (30 units)")
    private String transferToShelfA(String productCode) {
        TransferPage transferPage = new TransferPage(driver);
        transferPage.openOperationType("Internal Transfers");
        transferPage.createNew();
        transferPage.addProductLine(productCode, 30);
        // Setting the destination before adding the product line gets
        // silently reverted to the operation type's default (WH1/Stock) by
        // the line's own onchange -- set it last, right before validating.
        transferPage.setDestinationLocation("QA Shelf A");
        new DeliveryPage(driver).validate();
        return transferPage.getReference();
    }

    @Step("Inventory adjustment: correct main stock count to 80")
    private void adjustMainStockCount(String productCode) {
        new InventoryAdjustmentPage(driver).setCountedQuantity(productCode, "WH1/Stock", 80);
    }

    @Step("Reserve and deliver 20 units via a sales order")
    private void reserveAndDeliver(String productCode) throws InterruptedException {
        QuotationPage quotationPage = new QuotationPage(driver);
        quotationPage.openNewQuotation();
        quotationPage.selectCustomer(TestData.CUSTOMER_ONE);
        quotationPage.addOrderLine(productCode, 20);
        quotationPage.save();
        quotationPage.confirmOrder();
        quotationPage.openDeliverySmartButton();
        new DeliveryPage(driver).validate();
        // The Validate click resolves before the backend finishes committing
        // the resulting stock move/quant updates; querying the DB
        // immediately after can observe a transient pre-commit state.
        Thread.sleep(5000);
    }

    @Step("Validate stock quantities and inventory valuation in the database")
    private void validateDatabaseConsistency(String productCode, String internalTransferReference) throws Exception {
        try (DbClient db = new DbClient()) {
            // WH1/Stock: 100 received - 30 transferred out = 70, adjusted to 80, then -20 delivered = 60
            InventoryDbValidator.validateOnHandQuantity(db, productCode, "WH1/Stock", 60);
            // 30 transferred into QA Shelf A, untouched since
            InventoryDbValidator.validateOnHandQuantity(db, productCode, "WH1/Stock/QA Shelf A", 30);
            InventoryDbValidator.validateTransferDone(db, internalTransferReference);
            java.util.Map<String, Object> valuationLine = InventoryDbValidator.validateValuationEntryPosted(db, productCode);
            Assert.assertEquals(valuationLine.get("state"), "done");
            Assert.assertNotEquals(((Number) valuationLine.get("value")).doubleValue(), 0.0);
        }
    }
}
