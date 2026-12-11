package com.odooqa.pages.common;

import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;

public class HomePage extends BasePage {
    private static final By MAIN_NAVBAR = By.cssSelector(".o_main_navbar");
    private static final By USER_MENU = By.cssSelector(".o_user_menu");

    public HomePage(WebDriver driver) {
        super(driver);
    }

    public boolean isLoaded() {
        try {
            waitVisible(MAIN_NAVBAR);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    public void openUserMenu() {
        click(USER_MENU);
    }
}
