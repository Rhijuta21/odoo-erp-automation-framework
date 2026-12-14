package com.odooqa.pages.inventory;

import com.odooqa.pages.common.BasePage;
import org.openqa.selenium.By;
import org.openqa.selenium.JavascriptExecutor;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;

import java.time.Duration;
import java.util.List;

public class TransferPage extends BasePage {
    private static final By DESTINATION_LOCATION_INPUT = By.cssSelector(".o_field_widget[name='location_dest_id'] input");
    private static final By LAST_BREADCRUMB = By.cssSelector(".o_breadcrumb .o_last_breadcrumb_item, .o_breadcrumb li:last-child");

    private String pendingOperationTypeCardTitle;

    public TransferPage(WebDriver driver) {
        super(driver);
    }

    /** Only confirms the operation type's kanban card exists -- the actual
     * navigation happens in createNew(), which needs the card title to
     * resolve the operation type id. */
    public void openOperationType(String cardTitle) {
        open("/odoo/inventory");
        wait.until(d -> !d.findElements(By.xpath(
                "//article[contains(@class,'o_kanban_record')][contains(., '" + cardTitle + "')]")).isEmpty());
        pendingOperationTypeCardTitle = cardTitle;
    }

    /**
     * Clicking the kanban card's action button and then a separate "New"
     * button raced Owl's re-render between the two clicks and
     * occasionally created two separate draft pickings for one logical
     * "New" click (confirmed via direct DB inspection: two near-identical
     * draft stock.picking rows created milliseconds apart), even with a
     * settle pause between the clicks. Creating the record directly via
     * an authenticated in-page fetch -- the same technique already used
     * elsewhere in this codebase when no stable UI button exists --
     * removes the race entirely by making creation a single atomic call.
     */
    public void createNew() {
        String script =
                "var cardTitle = arguments[0];" +
                "var callback = arguments[1];" +
                "function callKw(model, method, args) {" +
                "  return fetch('/web/dataset/call_kw', {" +
                "    method: 'POST'," +
                "    headers: {'Content-Type': 'application/json'}," +
                "    body: JSON.stringify({jsonrpc:'2.0', method:'call', params:{model: model, method: method, args: args, kwargs: {}}})" +
                "  }).then(function(r){ return r.json(); }).then(function(body){ return body.result; });" +
                "}" +
                "callKw('stock.picking.type', 'search_read', [[['name','like', cardTitle]], ['id']])" +
                "  .then(function(types){ return callKw('stock.picking', 'create', [[{picking_type_id: types[0].id}]]); })" +
                "  .then(function(ids){ callback(ids[0]); });";
        Object idObj = ((JavascriptExecutor) driver).executeAsyncScript(script, pendingOperationTypeCardTitle);
        long id = ((Number) idObj).longValue();
        // "/odoo/inventory/<id>" resolves to the Inventory app's default
        // model (not stock.picking) and lands on the wrong record --
        // the explicit-model form "/odoo/<model>/<id>" is what actually
        // opens this picking's form view directly.
        open("/odoo/stock.picking/" + id);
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
