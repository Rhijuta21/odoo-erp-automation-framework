package com.odooqa.tests.smoke;

import com.odooqa.core.Config;
import com.odooqa.core.TestData;
import com.odooqa.pages.common.HomePage;
import com.odooqa.pages.common.LoginPage;
import com.odooqa.tests.BaseTest;
import io.qameta.allure.Description;
import io.qameta.allure.Epic;
import io.qameta.allure.Feature;
import org.testng.Assert;
import org.testng.annotations.Test;

@Epic("Smoke")
@Feature("Authentication")
public class LoginSmokeTest extends BaseTest {

    @Test(description = "A seeded user can log into Odoo with valid credentials")
    @Description("Verifies Docker Odoo 20 + seeded test data are reachable end-to-end")
    public void validUserCanLogIn() {
        LoginPage loginPage = new LoginPage(driver);
        loginPage.open(Config.baseUrl() + "/web/login?db=" + Config.database());

        HomePage homePage = loginPage.loginAs(TestData.SALES_MANAGER, TestData.DEFAULT_PASSWORD);

        Assert.assertTrue(homePage.isLoaded(), "Expected the Odoo main navbar to load after login");
    }

    @Test(description = "An invalid password is rejected with a login error")
    public void invalidPasswordIsRejected() {
        LoginPage loginPage = new LoginPage(driver);
        loginPage.open(Config.baseUrl() + "/web/login?db=" + Config.database());

        loginPage.loginAs(TestData.SALES_MANAGER, "wrong-password");

        Assert.assertTrue(loginPage.hasLoginError(), "Expected a login error message for invalid credentials");
    }
}
