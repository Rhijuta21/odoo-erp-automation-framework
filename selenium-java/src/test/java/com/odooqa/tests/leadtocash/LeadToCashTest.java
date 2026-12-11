package com.odooqa.tests.leadtocash;

import com.odooqa.core.Config;
import com.odooqa.core.DbClient;
import com.odooqa.core.LeadToCashDbValidator;
import com.odooqa.core.TestData;
import com.odooqa.pages.accounting.InvoicePage;
import com.odooqa.pages.common.HomePage;
import com.odooqa.pages.common.LoginPage;
import com.odooqa.pages.crm.CrmLeadPage;
import com.odooqa.pages.inventory.DeliveryPage;
import com.odooqa.pages.sales.QuotationPage;
import com.odooqa.tests.BaseTest;
import io.qameta.allure.Description;
import io.qameta.allure.Epic;
import io.qameta.allure.Feature;
import io.qameta.allure.Step;
import org.testng.Assert;
import org.testng.annotations.Test;

@Epic("Lead-to-Cash")
@Feature("End-to-end business workflow")
public class LeadToCashTest extends BaseTest {

    @Test(description = "Lead converts through opportunity, quotation, delivery, invoice and payment")
    @Description("CRM Lead -> Opportunity -> Quotation -> Confirm -> Deliver -> Invoice -> Pay -> DB-verified")
    public void leadToCashFullChain() throws Exception {
        LoginPage loginPage = new LoginPage(driver);
        loginPage.open(Config.baseUrl() + "/web/login?db=" + Config.database());
        HomePage homePage = loginPage.loginAs(TestData.BUSINESS_ADMIN, TestData.DEFAULT_PASSWORD);
        Assert.assertTrue(homePage.isLoaded(), "Expected Odoo main navbar after login");

        createLeadAndConvert();
        String orderReference = createQuotationAndConfirm();
        validateDelivery();
        payInvoice(orderReference);
        validateDatabaseConsistency(orderReference);
    }

    @Step("Create CRM lead and convert to opportunity")
    private void createLeadAndConvert() {
        CrmLeadPage crmLeadPage = new CrmLeadPage(driver);
        crmLeadPage.openLeads();
        crmLeadPage.createLead("QA Selenium Lead-to-Cash Opportunity", TestData.CUSTOMER_ONE);
        crmLeadPage.convertToOpportunity();
    }

    @Step("Create quotation, add product, confirm order")
    private String createQuotationAndConfirm() {
        QuotationPage quotationPage = new QuotationPage(driver);
        quotationPage.openNewQuotation();
        quotationPage.selectCustomer(TestData.CUSTOMER_ONE);
        quotationPage.addOrderLine(TestData.PRODUCT_WIDGET_STANDARD, 3);
        quotationPage.save();
        quotationPage.confirmOrder();
        return quotationPage.getOrderReference();
    }

    @Step("Validate delivery")
    private void validateDelivery() {
        QuotationPage quotationPage = new QuotationPage(driver);
        quotationPage.openDeliverySmartButton();
        DeliveryPage deliveryPage = new DeliveryPage(driver);
        deliveryPage.validate();
    }

    @Step("Create and post invoice, register payment")
    private void payInvoice(String orderReference) {
        QuotationPage quotationPage = new QuotationPage(driver);
        quotationPage.reopen(orderReference);
        quotationPage.createInvoice();
        InvoicePage invoicePage = new InvoicePage(driver);
        invoicePage.post();
        invoicePage.registerPayment();

        String paymentState = invoicePage.getPaymentState();
        Assert.assertEquals(paymentState, "Paid", "Expected invoice payment state to be Paid");
    }

    @Step("Validate database consistency (sale/stock/accounting)")
    private void validateDatabaseConsistency(String orderReference) throws Exception {
        try (DbClient db = new DbClient()) {
            LeadToCashDbValidator.validateFullChain(db, orderReference);
        }
    }
}
