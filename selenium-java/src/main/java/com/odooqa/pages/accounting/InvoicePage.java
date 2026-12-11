package com.odooqa.pages.accounting;

import com.odooqa.pages.common.BasePage;
import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;
import org.openqa.selenium.support.ui.WebDriverWait;

import java.time.Duration;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;

public class InvoicePage extends BasePage {
    private static final List<String> PAYMENT_STATES =
            List.of("Not Paid", "Paid", "Partially Paid", "In Payment", "Reversed");
    private static final By INVOICE_DATE_INPUT = By.cssSelector(".o_field_widget[name='invoice_date'] input");
    private static final By CONFIRM_BUTTON = By.xpath("//button[normalize-space(.)='Confirm']");

    public InvoicePage(WebDriver driver) {
        super(driver);
    }

    /** Vendor bills created via action_create_invoice land with Bill Date
     * empty (required field) -- posting silently fails validation and stays
     * Draft unless it's filled first. Customer invoices auto-populate this,
     * so the empty check makes this a no-op there. */
    public void fillBillDateIfRequired() {
        WebElement dateInput = waitVisible(INVOICE_DATE_INPUT);
        if (dateInput.getAttribute("value").isEmpty()) {
            String formatted = LocalDate.now().format(DateTimeFormatter.ofPattern("MM/dd/yyyy"));
            dateInput.click();
            // sendKeys fires real keystrokes (unlike a JS value-set), which
            // this masked date widget needs; Enter confirms the calendar
            // popup's highlighted day (Escape cancels the edit instead).
            dateInput.sendKeys(formatted);
            dateInput.sendKeys(org.openqa.selenium.Keys.ENTER);
        }
    }

    /**
     * The server-side post can succeed while the client stays stuck
     * rendering (observed with many near-identical bills piled up from
     * repeated test runs). Reload once if the Confirm button hasn't
     * disappeared quickly, rather than trusting the UI alone.
     */
    public void post() {
        fillBillDateIfRequired();
        clickButtonByText("Confirm");

        boolean settled = waitUntilHidden(CONFIRM_BUTTON, Duration.ofSeconds(10));
        if (!settled) {
            driver.navigate().refresh();
            waitUntilHidden(CONFIRM_BUTTON, Duration.ofSeconds(15));
        }
    }

    private boolean waitUntilHidden(By locator, Duration timeout) {
        try {
            new WebDriverWait(driver, timeout).until(d -> {
                for (WebElement el : d.findElements(locator)) {
                    if (el.isDisplayed()) {
                        return false;
                    }
                }
                return true;
            });
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    public void registerPayment() {
        WebElement payButton = wait.until(d -> {
            WebElement el = d.findElement(By.xpath("//button[normalize-space(.)='Pay']"));
            return el.isDisplayed() ? el : null;
        });
        payButton.click();
        clickButtonByText("Create Payment");
    }

    public String getPaymentState() {
        return wait.until(d -> {
            for (String state : PAYMENT_STATES) {
                List<WebElement> matches = d.findElements(
                        By.xpath("//*[not(*) and normalize-space(.)='" + state + "']"));
                for (WebElement el : matches) {
                    if (el.isDisplayed()) {
                        return state;
                    }
                }
            }
            return null;
        });
    }
}
