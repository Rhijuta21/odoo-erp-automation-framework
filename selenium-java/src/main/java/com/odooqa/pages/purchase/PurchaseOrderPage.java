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
        qtyInput.clear();
        qtyInput.sendKeys(String.valueOf(quantity));

        List<WebElement> priceInputs = driver.findElements(By.cssSelector("div[name='price_unit'] input"));
        WebElement priceInput = priceInputs.get(priceInputs.size() - 1);
        priceInput.clear();
        priceInput.sendKeys(String.valueOf(unitPrice));
        priceInput.sendKeys(org.openqa.selenium.Keys.TAB);
    }

    public void confirmOrder() {
        jsClick(waitClickable(CONFIRM_ORDER_BUTTON));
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
