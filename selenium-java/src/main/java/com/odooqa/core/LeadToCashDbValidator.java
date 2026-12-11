package com.odooqa.core;

import java.sql.SQLException;
import java.util.List;
import java.util.Map;

/** Database-level consistency checks for the Lead-to-Cash workflow,
 * mirroring database-validation/validators/lead_to_cash.py. */
public final class LeadToCashDbValidator {
    private LeadToCashDbValidator() {
    }

    public static Map<String, Object> validateSaleOrderConfirmed(DbClient db, String orderName) throws SQLException {
        Map<String, Object> order = db.queryOne(
                "SELECT name, state, partner_id FROM sale_order WHERE name = ?", orderName);
        if (order == null) {
            throw new AssertionError("sale_order " + orderName + " not found");
        }
        if (!"sale".equals(order.get("state"))) {
            throw new AssertionError("sale_order " + orderName + " expected state=sale, got " + order.get("state"));
        }
        return order;
    }

    public static Map<String, Object> validateDeliveryDone(DbClient db, String orderName) throws SQLException {
        Map<String, Object> picking = db.queryOne(
                "SELECT name, state FROM stock_picking WHERE origin = ? ORDER BY id DESC LIMIT 1", orderName);
        if (picking == null) {
            throw new AssertionError("no stock_picking found with origin=" + orderName);
        }
        if (!"done".equals(picking.get("state"))) {
            throw new AssertionError("stock_picking " + picking.get("name") + " expected state=done, got " + picking.get("state"));
        }
        return picking;
    }

    public static Map<String, Object> validateInvoicePostedAndPaid(DbClient db, String orderName) throws SQLException {
        Map<String, Object> invoice = db.queryOne(
                "SELECT name, state, payment_state FROM account_move "
                        + "WHERE invoice_origin = ? AND move_type = 'out_invoice' ORDER BY id DESC LIMIT 1",
                orderName);
        if (invoice == null) {
            throw new AssertionError("no customer invoice found with invoice_origin=" + orderName);
        }
        if (!"posted".equals(invoice.get("state"))) {
            throw new AssertionError("invoice " + invoice.get("name") + " expected state=posted, got " + invoice.get("state"));
        }
        if (!List.of("paid", "in_payment").contains(invoice.get("payment_state"))) {
            throw new AssertionError("invoice " + invoice.get("name") + " expected payment_state=paid, got " + invoice.get("payment_state"));
        }
        return invoice;
    }

    public static Map<String, Object> validatePaymentReconciled(DbClient db, Object partnerId) throws SQLException {
        Map<String, Object> payment = db.queryOne(
                "SELECT name, state FROM account_payment WHERE partner_id = ? ORDER BY id DESC LIMIT 1", partnerId);
        if (payment == null) {
            throw new AssertionError("no account_payment found for partner_id=" + partnerId);
        }
        if (!List.of("paid", "reconciled").contains(payment.get("state"))) {
            throw new AssertionError("payment " + payment.get("name") + " expected state in (paid, reconciled), got " + payment.get("state"));
        }
        return payment;
    }

    public static void validateFullChain(DbClient db, String orderName) throws SQLException {
        Map<String, Object> order = validateSaleOrderConfirmed(db, orderName);
        validateDeliveryDone(db, orderName);
        validateInvoicePostedAndPaid(db, orderName);
        validatePaymentReconciled(db, order.get("partner_id"));
    }
}
