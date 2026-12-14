package com.odooqa.tests.multicompany;

import com.odooqa.core.Config;
import com.odooqa.core.DbClient;
import com.odooqa.core.DriverFactory;
import com.odooqa.core.MultiCompanyDbValidator;
import com.odooqa.core.TestData;
import com.odooqa.pages.common.HomePage;
import com.odooqa.pages.common.LoginPage;
import com.odooqa.pages.sales.QuotationPage;
import io.qameta.allure.Description;
import io.qameta.allure.Epic;
import io.qameta.allure.Feature;
import io.qameta.allure.Step;
import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;
import org.openqa.selenium.support.ui.WebDriverWait;
import org.testng.Assert;
import org.testng.annotations.Test;

import java.time.Duration;
import java.util.List;

@Epic("Multi-Company")
@Feature("Data isolation across companies")
public class MultiCompanyTest {

    @Test(description = "Orders are scoped to their own company and invisible across the company boundary")
    @Description("Two independent sessions each confirm their own company's order, then cross-check neither is visible to the other")
    public void multiCompanyIsolation() throws Exception {
        WebDriver primeDriver = DriverFactory.createIndependentDriver();
        WebDriver secondaryDriver = DriverFactory.createIndependentDriver();
        try {
            String primeOrderReference = loginAndCreateOrder(primeDriver, TestData.BUSINESS_ADMIN, 3);
            String secondaryOrderReference = loginAndCreateOrder(secondaryDriver, TestData.COMPANY2_USER, 2);

            boolean primeVisibleToSecondary = canSeeOrderInList(secondaryDriver, primeOrderReference);
            Assert.assertFalse(primeVisibleToSecondary,
                    primeOrderReference + " (QA Prime Inc) should not be visible to a QA Secondary Ltd session");

            boolean secondaryVisibleToPrime = canSeeOrderInList(primeDriver, secondaryOrderReference);
            Assert.assertFalse(secondaryVisibleToPrime,
                    secondaryOrderReference + " (QA Secondary Ltd) should not be visible to a QA Prime Inc session");

            validateDatabaseConsistency(primeOrderReference, secondaryOrderReference);
        } finally {
            primeDriver.quit();
            secondaryDriver.quit();
        }
    }

    @Step("Log in as {1} and confirm an order")
    private String loginAndCreateOrder(WebDriver driver, String login, int quantity) {
        LoginPage loginPage = new LoginPage(driver);
        loginPage.open(Config.baseUrl() + "/web/login?db=" + Config.database());
        HomePage homePage = loginPage.loginAs(login, TestData.DEFAULT_PASSWORD);
        Assert.assertTrue(homePage.isLoaded(), "Expected Odoo main navbar after login for " + login);

        QuotationPage quotationPage = new QuotationPage(driver);
        quotationPage.openNewQuotation();
        quotationPage.selectCustomer(TestData.CUSTOMER_ONE);
        quotationPage.addOrderLine(TestData.PRODUCT_WIDGET_STANDARD, quantity);
        quotationPage.save();
        quotationPage.confirmOrder();
        return quotationPage.getOrderReference();
    }

    @Step("Search the Sales list for {1}")
    private boolean canSeeOrderInList(WebDriver driver, String orderReference) {
        driver.get(Config.baseUrl() + "/odoo/sales");
        WebElement searchInput = new WebDriverWait(driver, Duration.ofSeconds(15)).until(d -> {
            List<WebElement> inputs = d.findElements(By.cssSelector(".o_searchview_input"));
            return inputs.isEmpty() ? null : inputs.get(0);
        });
        searchInput.click();
        searchInput.sendKeys(orderReference);
        searchInput.sendKeys(org.openqa.selenium.Keys.ENTER);
        try {
            Thread.sleep(1500);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        return !driver.findElements(By.cssSelector(".o_data_row")).isEmpty();
    }

    @Step("Validate database consistency (company scoping)")
    private void validateDatabaseConsistency(String primeOrderReference, String secondaryOrderReference) throws Exception {
        try (DbClient db = new DbClient()) {
            MultiCompanyDbValidator.validateOrderCompany(db, primeOrderReference, "QA Prime Inc");
            MultiCompanyDbValidator.validateOrderCompany(db, secondaryOrderReference, "QA Secondary Ltd");
            MultiCompanyDbValidator.validateDeliveryWarehouseCompany(db, primeOrderReference, "WH1");
            MultiCompanyDbValidator.validateDeliveryWarehouseCompany(db, secondaryOrderReference, "WH2");
        }
    }
}
