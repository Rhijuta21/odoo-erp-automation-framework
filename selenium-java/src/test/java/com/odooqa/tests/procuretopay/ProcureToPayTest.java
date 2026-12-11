package com.odooqa.tests.procuretopay;

import com.odooqa.core.Config;
import com.odooqa.core.DbClient;
import com.odooqa.core.ProcureToPayDbValidator;
import com.odooqa.core.TestData;
import com.odooqa.pages.accounting.InvoicePage;
import com.odooqa.pages.common.HomePage;
import com.odooqa.pages.common.LoginPage;
import com.odooqa.pages.inventory.DeliveryPage;
import com.odooqa.pages.purchase.PurchaseOrderPage;
import com.odooqa.tests.BaseTest;
import io.qameta.allure.Description;
import io.qameta.allure.Epic;
import io.qameta.allure.Feature;
import io.qameta.allure.Step;
import org.testng.Assert;
import org.testng.annotations.Test;

@Epic("Procure-to-Pay")
@Feature("End-to-end business workflow")
public class ProcureToPayTest extends BaseTest {

    @Test(description = "RFQ converts through confirmed PO, receipt, vendor bill and payment")
    @Description("RFQ -> Confirm PO -> Receive/Validate -> Vendor Bill -> Post -> Pay -> DB-verified")
    public void procureToPayFullChain() throws Exception {
        LoginPage loginPage = new LoginPage(driver);
        loginPage.open(Config.baseUrl() + "/web/login?db=" + Config.database());
        HomePage homePage = loginPage.loginAs(TestData.BUSINESS_ADMIN, TestData.DEFAULT_PASSWORD);
        Assert.assertTrue(homePage.isLoaded(), "Expected Odoo main navbar after login");

        String orderReference = createRfqAndConfirm();
        receiveAndValidate();
        payVendorBill(orderReference);
        validateDatabaseConsistency(orderReference);
    }

    @Step("Create RFQ, add product, confirm into purchase order")
    private String createRfqAndConfirm() {
        PurchaseOrderPage purchaseOrderPage = new PurchaseOrderPage(driver);
        purchaseOrderPage.openNewRfq();
        purchaseOrderPage.selectVendor(TestData.VENDOR_ONE);
        purchaseOrderPage.addOrderLine(TestData.PRODUCT_WIDGET_STANDARD, 5, 50);
        purchaseOrderPage.confirmOrder();
        return purchaseOrderPage.getOrderReference();
    }

    @Step("Receive products and validate inventory")
    private void receiveAndValidate() {
        PurchaseOrderPage purchaseOrderPage = new PurchaseOrderPage(driver);
        purchaseOrderPage.openReceiptSmartButton();
        DeliveryPage deliveryPage = new DeliveryPage(driver);
        deliveryPage.validate();
    }

    @Step("Create and post vendor bill, register payment")
    private void payVendorBill(String orderReference) {
        PurchaseOrderPage purchaseOrderPage = new PurchaseOrderPage(driver);
        purchaseOrderPage.createBillViaAction(orderReference);
        purchaseOrderPage.reopen(orderReference);
        purchaseOrderPage.openVendorBillSmartButton();

        InvoicePage invoicePage = new InvoicePage(driver);
        invoicePage.post();
        invoicePage.registerPayment();

        String paymentState = invoicePage.getPaymentState();
        Assert.assertEquals(paymentState, "Paid", "Expected vendor bill payment state to be Paid");
    }

    @Step("Validate database consistency (purchase/stock/accounting)")
    private void validateDatabaseConsistency(String orderReference) throws Exception {
        try (DbClient db = new DbClient()) {
            ProcureToPayDbValidator.validateFullChain(db, orderReference);
        }
    }
}
