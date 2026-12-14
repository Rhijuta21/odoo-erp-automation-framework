package com.odooqa.pages.purchase;

import com.odooqa.pages.common.BasePage;
import org.openqa.selenium.By;
import org.openqa.selenium.JavascriptExecutor;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;
import org.openqa.selenium.support.ui.WebDriverWait;

import java.time.Duration;
import java.util.List;

public class PurchaseOrderPage extends BasePage {
    private static final By CONFIRM_ORDER_BUTTON = By.xpath("//button[normalize-space(.)='Confirm Order']");
    private static final By APPROVE_ORDER_BUTTON = By.xpath("//button[normalize-space(.)='Approve Order']");
    private static final By CURRENT_STATE_BUTTON = By.cssSelector(".o_arrow_button_current");
    private static final By NAME_FIELD = By.cssSelector(".o_field_widget[name='name'] span");

    public PurchaseOrderPage(WebDriver driver) {
        super(driver);
    }

    public void openNewRfq() {
        open("/odoo/purchase/new");
    }

    public void reopen(String orderReference) {
        openRecordByName("purchase.order", orderReference, "purchase");
    }

    public void selectVendor(String vendorName) {
        selectMany2One("partner_id", vendorName);
    }

    public void addOrderLine(String productCode, int quantity, double unitPrice) {
        clickButtonByText("Add a product");

        WebElement lastRow = wait.until(d -> {
            List<WebElement> rows = d.findElements(By.xpath(
                    "//tr[.//button[@aria-label='Delete row' or @title='Delete row' or contains(text(),'delete')]]"));
            return rows.isEmpty() ? null : rows.get(rows.size() - 1);
        });
        WebElement productInput = lastRow.findElements(By.tagName("input")).get(0);
        jsClick(productInput);
        productInput.sendKeys(productCode);
        clickDropdownItemContaining(productCode);

        List<WebElement> qtyInputs = driver.findElements(By.cssSelector("div[name='product_qty'] input"));
        WebElement qtyInput = qtyInputs.get(qtyInputs.size() - 1);
        setValueAtomically(qtyInput, String.valueOf(quantity));

        List<WebElement> priceInputs = driver.findElements(By.cssSelector("div[name='price_unit'] input"));
        WebElement priceInput = priceInputs.get(priceInputs.size() - 1);
        setValueAtomically(priceInput, String.valueOf(unitPrice));
        priceInput.sendKeys(org.openqa.selenium.Keys.TAB);
    }

    public void confirmOrder() {
        jsClick(waitClickable(CONFIRM_ORDER_BUTTON));
    }

    /** Only reachable once the order is in the "To Approve" state (a
     * company with po_double_validation='two_step' routes orders above the
     * threshold here instead of straight to "purchase" on Confirm Order) --
     * and only by a user with enough Purchase rights to self-approve. */
    public void approveOrder() {
        jsClick(waitClickable(APPROVE_ORDER_BUTTON));
    }

    /**
     * The statusbar stepper's "current" class can still point at the
     * previous step for a moment after a state-changing click resolves
     * (the model update and the stepper's re-render aren't the same
     * tick) -- poll for the expected label rather than reading the
     * stepper once, which can catch it mid-transition. Odoo's Owl
     * framework can also leave a stale duplicate stepper node behind
     * mid-transition (same quirk BasePage.waitVisible works around), so
     * check every match rather than assuming the first is the live one.
     *
     * The server-side state change can also succeed while the client
     * stays stuck rendering the old stepper (the same class of issue
     * InvoicePage.post() works around) -- reload once if the expected
     * label hasn't shown up quickly, rather than waiting out the full
     * timeout against a client that's never going to repaint on its own.
     */
    public void waitForState(String expectedLabel) {
        if (hasState(expectedLabel, Duration.ofSeconds(15))) {
            return;
        }
        driver.navigate().refresh();
        if (!hasState(expectedLabel, Duration.ofSeconds(20))) {
            throw new org.openqa.selenium.TimeoutException(
                    "Expected purchase order state '" + expectedLabel + "' never appeared, even after reload");
        }
    }

    private boolean hasState(String expectedLabel, Duration timeout) {
        try {
            new WebDriverWait(driver, timeout).until(d -> {
                for (WebElement el : d.findElements(CURRENT_STATE_BUTTON)) {
                    if (expectedLabel.equals(el.getText().trim())) {
                        return true;
                    }
                }
                return false;
            });
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    public void openReceiptSmartButton() {
        WebElement receiptButton = wait.until(d -> {
            List<WebElement> buttons = d.findElements(By.xpath("//button[contains(., 'Receipt')]"));
            return buttons.isEmpty() ? null : buttons.get(0);
        });
        receiptButton.click();
        wait.until(d -> !d.findElements(By.xpath("//button[normalize-space(.)='Validate']")).isEmpty());
    }

    /**
     * This Odoo build exposes no stable "Create Bill" UI button on a fully
     * received PO. The real action (confirmed via direct RPC exploration)
     * is the public method purchase.order.action_create_invoice -- invoked
     * here via an authenticated in-page fetch, mirroring the Playwright
     * implementation.
     */
    public void createBillViaAction(String orderReference) {
        String script =
                "var orderName = arguments[0];" +
                "var callback = arguments[1];" +
                "function callKw(model, method, args) {" +
                "  return fetch('/web/dataset/call_kw', {" +
                "    method: 'POST'," +
                "    headers: {'Content-Type': 'application/json'}," +
                "    body: JSON.stringify({jsonrpc:'2.0', method:'call', params:{model: model, method: method, args: args, kwargs: {}}})" +
                "  }).then(function(r){ return r.json(); });" +
                "}" +
                "callKw('purchase.order', 'search_read', [[['name','=',orderName]], ['id']])" +
                "  .then(function(body){ return body.result[0].id; })" +
                "  .then(function(id){ return callKw('purchase.order', 'action_create_invoice', [[id]]); })" +
                "  .then(function(){ callback(true); });";
        ((JavascriptExecutor) driver).executeAsyncScript(script, orderReference);
    }

    public void openVendorBillSmartButton() {
        WebElement billButton = wait.until(d -> {
            List<WebElement> buttons = d.findElements(By.xpath("//button[contains(., 'Vendor Bill')]"));
            return buttons.isEmpty() ? null : buttons.get(0);
        });
        billButton.click();
    }

    public String getOrderReference() {
        return new WebDriverWait(driver, Duration.ofSeconds(30)).until(d -> {
            List<WebElement> matches = d.findElements(NAME_FIELD);
            for (WebElement el : matches) {
                if (el.isDisplayed() && !"New".equals(el.getText())) {
                    return el.getText().trim();
                }
            }
            return null;
        });
    }
}
