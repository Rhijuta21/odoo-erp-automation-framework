package com.odooqa.tests.returntorefund;

import com.odooqa.core.Config;
import com.odooqa.core.DbClient;
import com.odooqa.core.ReturnToRefundDbValidator;
import com.odooqa.core.TestData;
import com.odooqa.pages.accounting.InvoicePage;
import com.odooqa.pages.common.HomePage;
import com.odooqa.pages.common.LoginPage;
import com.odooqa.pages.inventory.DeliveryPage;
import com.odooqa.pages.sales.QuotationPage;
import com.odooqa.tests.BaseTest;
import io.qameta.allure.Description;
import io.qameta.allure.Epic;
import io.qameta.allure.Feature;
import io.qameta.allure.Step;
import org.testng.Assert;
import org.testng.annotations.Test;

import java.util.Map;

@Epic("Return-to-Refund")
@Feature("End-to-end business workflow")
public class ReturnToRefundTest extends BaseTest {

    @Test(description = "Delivered order is returned and refunded via a credit note")
    @Description("Confirm -> Deliver -> Return All -> Invoice -> Credit Note (Reverse) -> DB-verified")
    public void returnToRefundFullChain() throws Exception {
        LoginPage loginPage = new LoginPage(driver);
        loginPage.open(Config.baseUrl() + "/web/login?db=" + Config.database());
        HomePage homePage = loginPage.loginAs(TestData.BUSINESS_ADMIN, TestData.DEFAULT_PASSWORD);
        Assert.assertTrue(homePage.isLoaded(), "Expected Odoo main navbar after login");

        String orderReference = createQuotationAndConfirm();
        String deliveryReference = validateDelivery();
        returnDelivery();
        String invoiceReference = createAndPostInvoice(orderReference);
        String creditNoteReference = createCreditNote();
        validateDatabaseConsistency(orderReference, deliveryReference, invoiceReference, creditNoteReference);
    }

    @Step("Create quotation, add product, confirm order")
    private String createQuotationAndConfirm() {
        QuotationPage quotationPage = new QuotationPage(driver);
        quotationPage.openNewQuotation();
        quotationPage.selectCustomer(TestData.CUSTOMER_ONE);
        quotationPage.addOrderLine(TestData.PRODUCT_WIDGET_STANDARD, 5);
        quotationPage.save();
        quotationPage.confirmOrder();
        return quotationPage.getOrderReference();
    }

    @Step("Validate delivery")
    private String validateDelivery() {
        QuotationPage quotationPage = new QuotationPage(driver);
        quotationPage.openDeliverySmartButton();
        DeliveryPage deliveryPage = new DeliveryPage(driver);
        deliveryPage.validate();
        return deliveryPage.getReference();
    }

    @Step("Customer returns all units")
    private void returnDelivery() {
        DeliveryPage deliveryPage = new DeliveryPage(driver);
        deliveryPage.startReturn();
        deliveryPage.validate();
    }

    @Step("Create and post the customer invoice")
    private String createAndPostInvoice(String orderReference) {
        QuotationPage quotationPage = new QuotationPage(driver);
        quotationPage.reopen(orderReference);
        quotationPage.createInvoice();
        InvoicePage invoicePage = new InvoicePage(driver);
        invoicePage.post();
        return invoicePage.getReference();
    }

    @Step("Refund via a credit note (Reverse)")
    private String createCreditNote() {
        InvoicePage invoicePage = new InvoicePage(driver);
        invoicePage.createCreditNote();
        String creditNoteReference = invoicePage.getReference();
        String paymentState = invoicePage.getPaymentState();
        Assert.assertEquals(paymentState, "Paid", "Expected credit note payment state to be Paid");
        return creditNoteReference;
    }

    @Step("Validate database consistency (stock/accounting)")
    private void validateDatabaseConsistency(String orderReference, String deliveryReference,
            String invoiceReference, String creditNoteReference) throws Exception {
        try (DbClient db = new DbClient()) {
            Map<String, Object> delivery = ReturnToRefundDbValidator.validateDeliveryDone(db, orderReference);
            Assert.assertEquals(delivery.get("name"), deliveryReference);

            ReturnToRefundDbValidator.validateReturnDone(db, deliveryReference);

            Map<String, Object> invoice = ReturnToRefundDbValidator.validateInvoicePostedAndReversed(db, orderReference);
            Assert.assertEquals(invoice.get("name"), invoiceReference);

            Map<String, Object> creditNote = ReturnToRefundDbValidator.validateCreditNotePosted(db, invoice.get("id"));
            Assert.assertEquals(creditNote.get("name"), creditNoteReference);
            Assert.assertEquals(
                    ((Number) creditNote.get("amount_total")).doubleValue(),
                    ((Number) invoice.get("amount_total")).doubleValue());
        }
    }
}
