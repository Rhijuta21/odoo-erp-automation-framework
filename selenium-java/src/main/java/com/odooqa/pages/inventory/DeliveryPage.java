package com.odooqa.pages.inventory;

import com.odooqa.pages.common.BasePage;
import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;

public class DeliveryPage extends BasePage {
    private static final By VALIDATE_BUTTON = By.xpath("//button[normalize-space(.)='Validate']");
    private static final By MORE_HORIZ_BUTTON = By.xpath("//button[contains(@aria-label,'more_horiz') or contains(., 'more_horiz')]");
    private static final By APPLY_BUTTON = By.xpath("//button[normalize-space(.)='Apply']");

    public DeliveryPage(WebDriver driver) {
        super(driver);
    }

    public void validate() {
        try {
            if (!driver.findElement(VALIDATE_BUTTON).isDisplayed()) {
                driver.findElement(MORE_HORIZ_BUTTON).click();
            }
        } catch (Exception ignored) {
            try {
                driver.findElement(MORE_HORIZ_BUTTON).click();
            } catch (Exception ignoredToo) {
                // Validate must already be visible
            }
        }
        clickButtonByText("Validate");
        try {
            if (driver.findElement(APPLY_BUTTON).isDisplayed()) {
                driver.findElement(APPLY_BUTTON).click();
            }
        } catch (Exception ignored) {
        }
    }

    public void goToSourceDocument() {
        driver.navigate().back();
    }
}
