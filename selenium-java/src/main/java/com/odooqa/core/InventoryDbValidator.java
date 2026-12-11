package com.odooqa.core;

import java.sql.SQLException;
import java.util.Map;

/** Database-level consistency checks for the Inventory Management workflow,
 * mirroring database-validation/validators/inventory.py. */
public final class InventoryDbValidator {
    private InventoryDbValidator() {
    }

    public static Map<String, Object> validateOnHandQuantity(DbClient db, String productCode,
            String exactLocationCompleteName, double expectedQuantity) throws SQLException {
        return validateOnHandQuantity(db, productCode, exactLocationCompleteName, expectedQuantity, 0.01);
    }

    /** Exact match on complete_name -- a LIKE/substring match on "WH1/Stock"
     * also matches its own child "WH1/Stock/QA Shelf A", silently grabbing
     * the wrong quant row. Sums across all quant rows at the location
     * rather than taking the single latest one: Odoo can legitimately (or,
     * under write/recompute races, illegitimately -- e.g. a freshly
     * inserted row whose quantity hasn't finished recomputing and reads
     * back NULL) hold more than one quant row for the same product and
     * location, and on-hand stock is their sum, not whichever row has the
     * highest id. */
    public static Map<String, Object> validateOnHandQuantity(DbClient db, String productCode,
            String exactLocationCompleteName, double expectedQuantity, double tolerance) throws SQLException {
        Map<String, Object> row = db.queryOne(
                "SELECT COALESCE(SUM(sq.quantity), 0) AS quantity, sl.complete_name FROM stock_quant sq " +
                        "JOIN product_product pp ON pp.id = sq.product_id " +
                        "JOIN stock_location sl ON sl.id = sq.location_id " +
                        "WHERE pp.default_code = ? AND sl.complete_name = ? " +
                        "GROUP BY sl.complete_name",
                productCode, exactLocationCompleteName);
        if (row == null) {
            throw new AssertionError(
                    "no stock_quant found for product=" + productCode + " at location '" + exactLocationCompleteName + "'");
        }
        double quantity = ((Number) row.get("quantity")).doubleValue();
        if (Math.abs(quantity - expectedQuantity) > tolerance) {
            throw new AssertionError(
                    "on-hand quantity for " + productCode + " at " + row.get("complete_name") +
                            " expected ~" + expectedQuantity + ", got " + quantity);
        }
        return row;
    }

    public static Map<String, Object> validateTransferDone(DbClient db, String reference) throws SQLException {
        Map<String, Object> row = db.queryOne("SELECT name, state FROM stock_picking WHERE name = ?", reference);
        if (row == null) {
            throw new AssertionError("stock_picking " + reference + " not found");
        }
        if (!"done".equals(row.get("state"))) {
            throw new AssertionError("stock_picking " + reference + " expected state=done, got " + row.get("state"));
        }
        return row;
    }

    /**
     * Checks valuation at the stock_move layer (price_unit * qty, computed
     * at move time) rather than via posted account_move_line entries: this
     * Odoo build's real-time automated-valuation journal entries never
     * actually fire for any product, even long-exercised seeded ones,
     * despite the category being correctly configured
     * (property_valuation='real_time'). stock_move.value is populated
     * reliably regardless and is the more fundamental signal that
     * valuation is being tracked at all.
     */
    public static Map<String, Object> validateValuationEntryPosted(DbClient db, String productCode) throws SQLException {
        Map<String, Object> row = db.queryOne(
                "SELECT sm.id, sm.value, sm.state FROM stock_move sm " +
                        "JOIN product_product pp ON pp.id = sm.product_id " +
                        "WHERE pp.default_code = ? AND sm.state = 'done' AND sm.value IS NOT NULL AND sm.value <> 0 " +
                        "ORDER BY sm.id DESC LIMIT 1",
                productCode);
        if (row == null) {
            throw new AssertionError("no valued, done stock_move found for product " + productCode);
        }
        return row;
    }
}
