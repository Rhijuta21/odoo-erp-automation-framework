package com.odooqa.core;

import java.sql.SQLException;
import java.util.Map;

/** Database-level consistency checks for the Multi-Company workflow,
 * mirroring database-validation/validators/multi_company.py. */
public final class MultiCompanyDbValidator {
    private MultiCompanyDbValidator() {
    }

    public static Map<String, Object> validateOrderCompany(DbClient db, String orderName, String expectedCompanyName) throws SQLException {
        Map<String, Object> order = db.queryOne(
                "SELECT so.id, so.name, so.state, rc.name AS company_name "
                        + "FROM sale_order so JOIN res_company rc ON rc.id = so.company_id WHERE so.name = ?",
                orderName);
        if (order == null) {
            throw new AssertionError("sale_order " + orderName + " not found");
        }
        if (!expectedCompanyName.equals(order.get("company_name"))) {
            throw new AssertionError("sale_order " + orderName + " expected company=" + expectedCompanyName
                    + ", got " + order.get("company_name"));
        }
        return order;
    }

    /** The warehouse Odoo auto-assigns to a confirmed order's delivery must
     * belong to the same company as the order itself -- cross-company
     * warehouse assignment would be a real data-isolation bug. */
    public static Map<String, Object> validateDeliveryWarehouseCompany(DbClient db, String orderName, String expectedWarehouseCode) throws SQLException {
        Map<String, Object> picking = db.queryOne(
                "SELECT sp.id, sp.name, sw.code AS warehouse_code "
                        + "FROM stock_picking sp "
                        + "JOIN stock_picking_type spt ON spt.id = sp.picking_type_id "
                        + "JOIN stock_warehouse sw ON sw.id = spt.warehouse_id "
                        + "WHERE sp.origin = ? ORDER BY sp.id DESC LIMIT 1",
                orderName);
        if (picking == null) {
            throw new AssertionError("no stock_picking found with origin=" + orderName);
        }
        if (!expectedWarehouseCode.equals(picking.get("warehouse_code"))) {
            throw new AssertionError("delivery for " + orderName + " expected warehouse=" + expectedWarehouseCode
                    + ", got " + picking.get("warehouse_code"));
        }
        return picking;
    }
}
