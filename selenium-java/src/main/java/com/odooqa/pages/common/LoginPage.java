package com.odooqa.pages.common;

import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;

public class LoginPage extends BasePage {
    private static final By LOGIN_INPUT = By.id("login");
    private static final By PASSWORD_INPUT = By.id("password");
    private static final By SUBMIT_BUTTON = By.cssSelector("button[type='submit']");
    private static final By LOGIN_ERROR = By.cssSelector(".alert-danger");

    public LoginPage(WebDriver driver) {
        super(driver);
    }

    public HomePage loginAs(String login, String password) {
        type(LOGIN_INPUT, login);
        type(PASSWORD_INPUT, password);
        click(SUBMIT_BUTTON);
        return new HomePage(driver);
    }

    public boolean hasLoginError() {
        return !driver.findElements(LOGIN_ERROR).isEmpty();
    }
}
