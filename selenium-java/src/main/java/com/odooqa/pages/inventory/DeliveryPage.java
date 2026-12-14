package com.odooqa.pages.inventory;

import com.odooqa.pages.common.BasePage;
import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;
import org.openqa.selenium.support.ui.WebDriverWait;

import java.time.Duration;
import java.util.List;

public class DeliveryPage extends BasePage {
    private static final By VALIDATE_BUTTON = By.xpath("//button[normalize-space(.)='Validate']");
    private static final By MORE_HORIZ_BUTTON = By.xpath("//button[contains(@aria-label,'more_horiz') or contains(., 'more_horiz')]");
    private static final By APPLY_BUTTON = By.xpath("//button[normalize-space(.)='Apply']");
    private static final By MARK_AS_TODO_BUTTON = By.xpath("//button[normalize-space(.)='Mark as To Do']");
    private static final By RETURN_BUTTON = By.xpath("//button[normalize-space(.)='Return']");
    private static final By RETURN_ALL_BUTTON = By.xpath("//button[normalize-space(.)='Return All']");
    private static final By LAST_BREADCRUMB = By.cssSelector(".o_breadcrumb .o_last_breadcrumb_item, .o_breadcrumb li:last-child");

    public DeliveryPage(WebDriver driver) {
        super(driver);
    }

    public void validate() {
        // A picking created directly (not via a confirmed sale/purchase
        // order) starts in Draft, where Validate is visible but inert --
        // it needs "Mark as To Do" first to move to Ready before Validate
        // actually does anything.
        try {
            WebElement markAsToDo = driver.findElement(MARK_AS_TODO_BUTTON);
            if (markAsToDo.isDisplayed()) {
                jsClick(markAsToDo);
            }
        } catch (Exception ignored) {
        }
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

    /**
     * Opens the return wizard for a done delivery/receipt and pre-fills the
     * full originally-moved quantity. The resulting draft picking still
     * needs validate() called on it afterwards -- "Return All" sets
     * demand but doesn't itself confirm anything.
     */
    public void startReturn() {
        jsClick(waitClickable(RETURN_BUTTON));
        jsClick(waitClickable(RETURN_ALL_BUTTON));
    }

    /**
     * stock.picking only shows its reference in the breadcrumb once
     * validated, never as an editable H1 field. Mirrors
     * TransferPage.getReference's placeholder-skip fix.
     */
    public String getReference() {
        return new WebDriverWait(driver, Duration.ofSeconds(30)).until(d -> {
            List<WebElement> matches = d.findElements(LAST_BREADCRUMB);
            if (matches.isEmpty()) {
                return null;
            }
            String text = matches.get(matches.size() - 1).getText().trim();
            return (text.isEmpty() || "/".equals(text)) ? null : text;
        });
    }
}
