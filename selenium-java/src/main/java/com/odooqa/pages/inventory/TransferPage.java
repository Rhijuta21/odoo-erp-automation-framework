package com.odooqa.pages.inventory;

import com.odooqa.pages.common.BasePage;
import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;

import java.time.Duration;
import java.util.List;

public class TransferPage extends BasePage {
    private static final By NEW_BUTTON = By.xpath("//button[normalize-space(.)='New']");
    private static final By DESTINATION_LOCATION_INPUT = By.cssSelector(".o_field_widget[name='location_dest_id'] input");
    private static final By LAST_BREADCRUMB = By.cssSelector(".o_breadcrumb .o_last_breadcrumb_item, .o_breadcrumb li:last-child");

    public TransferPage(WebDriver driver) {
        super(driver);
    }

    public void openOperationType(String cardTitle) {
        open("/odoo/inventory");
        WebElement card = wait.until(d -> {
            List<WebElement> cards = d.findElements(By.xpath(
                    "//article[contains(@class,'o_kanban_record')][contains(., '" + cardTitle + "')]"));
            return cards.isEmpty() ? null : cards.get(0);
        });
        WebElement openButton = card.findElement(By.xpath(".//button[normalize-space(.)='Open']"));
        jsClick(openButton);
        // Without waiting for this navigation to actually land, a caller's
        // immediate createNew() can race the overview-to-list transition --
        // observed creating two separate draft pickings for one logical
        // "New" click (one from a stale leftover click target, one from the
        // real New button once the list finished loading). Confirm the URL
        // has actually left the overview page before returning.
        wait.until(d -> !d.getCurrentUrl().endsWith("/odoo/inventory"));
        settle();
    }

    public void createNew() {
        jsClick(waitClickable(NEW_BUTTON));
        wait.until(d -> d.getCurrentUrl().endsWith("/new"));
        settle();
    }

    /**
     * A fixed pause (not a condition wait) after each operation-type
     * navigation/creation step. Without it, the very next click can race
     * Owl's in-flight re-render and land twice -- observed creating two
     * separate draft pickings for what should have been a single "New"
     * click, even after the click target itself was confirmed clickable
     * and the URL had already updated.
     */
    private void settle() {
        try {
            Thread.sleep(1500);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    /**
     * Setting the destination before adding the product line gets silently
     * reverted to the operation type's default by the line's own onchange --
     * callers must set this last, right before validating. Uses clear() +
     * sendKeys() atomically rather than typing char-by-char into this
     * pre-populated field, mirroring the Playwright fill()-based fix: typing
     * into it mid-keystroke triggers the autocomplete's own auto-select and
     * leaks partial text into an adjacent row.
     */
    public void setDestinationLocation(String locationName) {
        WebElement input = waitVisible(DESTINATION_LOCATION_INPUT);
        jsClick(input);
        input.clear();
        input.sendKeys(locationName);
        clickDropdownItemContaining(locationName);
    }

    public void addProductLine(String productCode, int quantity) {
        clickButtonByText("Add a Product");

        WebElement lastRow = wait.until(d -> {
            List<WebElement> rows = d.findElements(By.xpath(
                    "//tr[.//button[@aria-label='Delete row' or @title='Delete row' or contains(text(),'delete')]]"));
            return rows.isEmpty() ? null : rows.get(rows.size() - 1);
        });
        WebElement productInput = lastRow.findElements(By.tagName("input")).get(0);
        jsClick(productInput);
        productInput.sendKeys(productCode);
        clickDropdownItemContaining(productCode);

        List<WebElement> qtyInputs = driver.findElements(By.cssSelector("div[name='product_uom_qty'] input"));
        WebElement qtyInput = qtyInputs.get(qtyInputs.size() - 1);
        qtyInput.clear();
        qtyInput.sendKeys(String.valueOf(quantity));
        qtyInput.sendKeys(org.openqa.selenium.Keys.TAB);
    }

    /**
     * stock.picking doesn't show its name as an editable H1 field like
     * sale.order/purchase.order -- it's only assigned once validated and
     * shown solely in the breadcrumb's last crumb. Call after validate().
     */
    public String getReference() {
        return new org.openqa.selenium.support.ui.WebDriverWait(driver, Duration.ofSeconds(30)).until(d -> {
            List<WebElement> matches = d.findElements(LAST_BREADCRUMB);
            if (matches.isEmpty()) {
                return null;
            }
            String text = matches.get(matches.size() - 1).getText().trim();
            // Right after validate() the breadcrumb can still show the
            // unassigned placeholder "/" for a moment before the real
            // sequence (e.g. "WH1/INT/00023") settles in.
            return (text.isEmpty() || "/".equals(text)) ? null : text;
        });
    }
}
