package com.odooqa.tests.approvalworkflow;

import com.odooqa.core.ApprovalWorkflowDbValidator;
import com.odooqa.core.Config;
import com.odooqa.core.DbClient;
import com.odooqa.core.DriverFactory;
import com.odooqa.core.TestData;
import com.odooqa.pages.common.HomePage;
import com.odooqa.pages.common.LoginPage;
import com.odooqa.pages.purchase.PurchaseOrderPage;
import io.qameta.allure.Description;
import io.qameta.allure.Epic;
import io.qameta.allure.Feature;
import io.qameta.allure.Step;
import org.openqa.selenium.WebDriver;
import org.testng.Assert;
import org.testng.annotations.Test;

@Epic("Approval Workflow")
@Feature("Purchase double-validation")
public class ApprovalWorkflowTest {

    @Test(description = "Purchase orders above the approval threshold require a second user to approve them")
    @Description("Below-threshold order confirms straight through; above-threshold order needs a Purchase/Administrator to approve it")
    public void approvalWorkflowFullChain() throws Exception {
        WebDriver requesterDriver = DriverFactory.createIndependentDriver();
        WebDriver approverDriver = DriverFactory.createIndependentDriver();
        try {
            String belowThresholdReference = createAndConfirmOrder(
                    requesterDriver, TestData.PURCHASE_REQUESTER, TestData.PRODUCT_WIDGET_STANDARD, 2, 50);
            PurchaseOrderPage requesterPoPage = new PurchaseOrderPage(requesterDriver);
            requesterPoPage.waitForState("Purchase Order");

            String aboveThresholdReference = createAndConfirmOrder(
                    requesterDriver, null, TestData.PRODUCT_WIDGET_PREMIUM, 10, 150);
            requesterPoPage.waitForState("To Approve");
            Assert.assertTrue(
                    requesterDriver.findElements(org.openqa.selenium.By.xpath("//button[normalize-space(.)='Approve Order']")).isEmpty(),
                    "requester (Purchase/User) should not see an Approve Order button");

            approveOrder(approverDriver, aboveThresholdReference);

            validateDatabaseConsistency(belowThresholdReference, aboveThresholdReference);
        } finally {
            requesterDriver.quit();
            approverDriver.quit();
        }
    }

    @Step("Create and confirm an RFQ as {1}")
    private String createAndConfirmOrder(WebDriver driver, String loginIfNeeded, String productCode, int quantity, double unitPrice) {
        if (loginIfNeeded != null) {
            LoginPage loginPage = new LoginPage(driver);
            loginPage.open(Config.baseUrl() + "/web/login?db=" + Config.database());
            HomePage homePage = loginPage.loginAs(loginIfNeeded, TestData.DEFAULT_PASSWORD);
            Assert.assertTrue(homePage.isLoaded(), "Expected Odoo main navbar after login for " + loginIfNeeded);
        }

        PurchaseOrderPage poPage = new PurchaseOrderPage(driver);
        poPage.openNewRfq();
        poPage.selectVendor(TestData.VENDOR_ONE);
        poPage.addOrderLine(productCode, quantity, unitPrice);
        poPage.confirmOrder();
        return poPage.getOrderReference();
    }

    @Step("Approve the held order as a Purchase/Administrator")
    private void approveOrder(WebDriver driver, String orderReference) {
        LoginPage loginPage = new LoginPage(driver);
        loginPage.open(Config.baseUrl() + "/web/login?db=" + Config.database());
        HomePage homePage = loginPage.loginAs(TestData.BUSINESS_ADMIN, TestData.DEFAULT_PASSWORD);
        Assert.assertTrue(homePage.isLoaded(), "Expected Odoo main navbar after login");

        PurchaseOrderPage poPage = new PurchaseOrderPage(driver);
        poPage.reopen(orderReference);
        poPage.waitForState("To Approve");
        poPage.approveOrder();
        poPage.waitForState("Purchase Order");
    }

    @Step("Validate database consistency (purchase order states)")
    private void validateDatabaseConsistency(String belowThresholdReference, String aboveThresholdReference) throws Exception {
        try (DbClient db = new DbClient()) {
            ApprovalWorkflowDbValidator.validatePurchaseOrderState(db, belowThresholdReference, "purchase");
            ApprovalWorkflowDbValidator.validatePurchaseOrderState(db, aboveThresholdReference, "purchase");
        }
    }
}
