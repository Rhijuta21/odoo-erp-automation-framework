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
    private static final By CREDIT_NOTE_BUTTON = By.xpath("//button[normalize-space(.)='Credit Note']");
    private static final By REVERSE_BUTTON = By.xpath("//button[normalize-space(.)='Reverse']");
    private static final By MODAL = By.cssSelector(".modal, .o_dialog");

    public InvoicePage(WebDriver driver) {
        super(driver);
    }

    /** Vendor bills created via action_create_invoice land with Bill Date
     * empty (required field) -- posting silently fails validation and stays
     * Draft unless it's filled first. Customer invoices and credit notes
     * (Reverse) auto-populate this, so the empty check makes this a no-op
     * there. When already populated, Odoo can instead render the field as
     * a plain read-only button (not an &lt;input&gt;) until clicked into --
     * but that element can also just not have rendered *yet*, so give the
     * real &lt;input&gt; a bounded wait to show up before concluding it
     * never will; an instant zero-wait findElements() check races the
     * lazy render and wrongly treats "hasn't rendered yet" the same as
     * "rendered read-only". */
    public void fillBillDateIfRequired() {
        WebElement dateInput;
        try {
            dateInput = new WebDriverWait(driver, Duration.ofSeconds(5)).until(d -> {
                List<WebElement> matches = d.findElements(INVOICE_DATE_INPUT);
                return matches.isEmpty() ? null : matches.get(0);
            });
        } catch (Exception e) {
            return;
        }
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

    /**
     * Opens the Credit Note wizard on a posted invoice, picks the plain
     * "Reverse" action (a pure refund, as opposed to "Reverse and Create
     * Invoice"), and posts the resulting draft credit note.
     */
    public void createCreditNote() {
        jsClick(waitClickable(CREDIT_NOTE_BUTTON));
        jsClick(waitClickable(REVERSE_BUTTON));
        // Reverse navigates to the newly created draft credit note record
        // -- without waiting for the wizard's modal backdrop to actually
        // clear, the very next click (inside post()) can land on dead
        // space behind it.
        try {
            new WebDriverWait(driver, Duration.ofSeconds(15)).until(d -> {
                for (WebElement el : d.findElements(MODAL)) {
                    if (el.isDisplayed()) {
                        return false;
                    }
                }
                return true;
            });
        } catch (Exception ignored) {
        }
        waitClickable(CONFIRM_BUTTON);
        post();
    }

    public String getReference() {
        By nameField = By.cssSelector(".o_field_widget[name='name'] span");
        return new WebDriverWait(driver, Duration.ofSeconds(15)).until(d -> {
            for (WebElement el : d.findElements(nameField)) {
                if (el.isDisplayed() && !el.getText().trim().isEmpty()) {
                    return el.getText().trim();
                }
            }
            return null;
        });
    }
}
