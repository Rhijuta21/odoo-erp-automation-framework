package com.odooqa.pages.inventory;

import com.odooqa.pages.common.BasePage;
import org.openqa.selenium.JavascriptExecutor;
import org.openqa.selenium.WebDriver;

public class InventoryAdjustmentPage extends BasePage {

    public InventoryAdjustmentPage(WebDriver driver) {
        super(driver);
    }

    /**
     * Performs a physical-count adjustment the same way the Inventory
     * Adjustments UI's "Counted Quantity" field + "Apply" button would: sets
     * stock.quant.inventory_quantity, then calls action_apply_inventory.
     * Invoked via an authenticated in-page fetch -- the exact public action
     * a UI button calls, without hunting a wizard-specific locator that
     * renders differently per view config. Mirrors
     * playwright-typescript's InventoryAdjustmentPage.setCountedQuantity.
     */
    public void setCountedQuantity(String productCode, String locationName, double newQuantity) {
        String script =
                "var productCode = arguments[0];" +
                "var locationName = arguments[1];" +
                "var newQuantity = arguments[2];" +
                "var callback = arguments[3];" +
                "function callKw(model, method, args) {" +
                "  return fetch('/web/dataset/call_kw', {" +
                "    method: 'POST'," +
                "    headers: {'Content-Type': 'application/json'}," +
                "    body: JSON.stringify({jsonrpc:'2.0', method:'call', params:{model: model, method: method, args: args, kwargs: {}}})" +
                "  }).then(function(r){ return r.json(); }).then(function(body){ return body.result; });" +
                "}" +
                "callKw('product.product', 'search_read', [[['default_code','=',productCode]], ['id']])" +
                "  .then(function(products) {" +
                "    var productId = products[0].id;" +
                // Exact match on complete_name: LIKE also matches this
                // location's own children (e.g. "WH1/Stock" substring-matches
                // "WH1/Stock/QA Shelf A"), picking the wrong quant row.
                "    return callKw('stock.location', 'search_read', [[['complete_name','=',locationName]], ['id']])" +
                "      .then(function(locations) {" +
                "        var locationId = locations[0].id;" +
                "        return callKw('stock.quant', 'search_read', [[['product_id','=',productId],['location_id','=',locationId]], ['id','quantity']])" +
                "          .then(function(quants) {" +
                "            if (quants.length > 0) {" +
                // Odoo can hold more than one quant row for the same
                // product+location (e.g. split by lot/package) -- on-hand
                // is their sum, so writing the target count onto just the
                // first row while ignoring the others' quantity silently
                // applies the wrong delta. Adjust only the first row, but
                // by however much makes the SUM converge on newQuantity.
                "              var sumOfOthers = quants.slice(1).reduce(function(total, q){ return total + q.quantity; }, 0);" +
                "              return callKw('stock.quant', 'write', [[quants[0].id], {inventory_quantity: newQuantity - sumOfOthers}])" +
                "                .then(function(){ return callKw('stock.quant', 'action_apply_inventory', [[quants[0].id]]); });" +
                "            } else {" +
                "              return callKw('stock.quant', 'create', [[{product_id: productId, location_id: locationId, inventory_quantity: newQuantity}]])" +
                "                .then(function(newQuantId){ return callKw('stock.quant', 'action_apply_inventory', [[newQuantId[0]]]); });" +
                "            }" +
                "          });" +
                "      });" +
                "  }).then(function(){ callback(true); });";
        ((JavascriptExecutor) driver).executeAsyncScript(script, productCode, locationName, newQuantity);
    }
}
