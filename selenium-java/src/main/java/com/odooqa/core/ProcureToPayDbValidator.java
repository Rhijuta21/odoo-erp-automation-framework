package com.odooqa.core;

import java.sql.SQLException;
import java.util.List;
import java.util.Map;

/** Database-level consistency checks for the Procure-to-Pay workflow,
 * mirroring database-validation/validators/procure_to_pay.py. */
public final class ProcureToPayDbValidator {
    private ProcureToPayDbValidator() {
    }

    public static Map<String, Object> validatePurchaseOrderConfirmed(DbClient db, String orderName) throws SQLException {
        Map<String, Object> order = db.queryOne(
                "SELECT name, state, partner_id FROM purchase_order WHERE name = ?", orderName);
        if (order == null) {
            throw new AssertionError("purchase_order " + orderName + " not found");
        }
        if (!"purchase".equals(order.get("state"))) {
            throw new AssertionError("purchase_order " + orderName + " expected state=purchase, got " + order.get("state"));
        }
        return order;
    }

    public static Map<String, Object> validateReceiptDone(DbClient db, String orderName) throws SQLException {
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

    public static Map<String, Object> validateBillPostedAndPaid(DbClient db, String orderName) throws SQLException {
        Map<String, Object> bill = db.queryOne(
                "SELECT name, state, payment_state FROM account_move "
                        + "WHERE invoice_origin = ? AND move_type = 'in_invoice' ORDER BY id DESC LIMIT 1",
                orderName);
        if (bill == null) {
            throw new AssertionError("no vendor bill found with invoice_origin=" + orderName);
        }
        if (!"posted".equals(bill.get("state"))) {
            throw new AssertionError("bill " + bill.get("name") + " expected state=posted, got " + bill.get("state"));
        }
        if (!List.of("paid", "in_payment").contains(bill.get("payment_state"))) {
            throw new AssertionError("bill " + bill.get("name") + " expected payment_state=paid, got " + bill.get("payment_state"));
        }
        return bill;
    }

    public static Map<String, Object> validatePaymentReconciled(DbClient db, Object partnerId) throws SQLException {
        Map<String, Object> payment = db.queryOne(
                "SELECT name, state FROM account_payment WHERE partner_id = ? AND payment_type = 'outbound' "
                        + "ORDER BY id DESC LIMIT 1",
                partnerId);
        if (payment == null) {
            throw new AssertionError("no outbound account_payment found for partner_id=" + partnerId);
        }
        if (!List.of("paid", "reconciled").contains(payment.get("state"))) {
            throw new AssertionError("payment " + payment.get("name") + " expected state in (paid, reconciled), got " + payment.get("state"));
        }
        return payment;
    }

    public static void validateFullChain(DbClient db, String orderName) throws SQLException {
        Map<String, Object> order = validatePurchaseOrderConfirmed(db, orderName);
        validateReceiptDone(db, orderName);
        validateBillPostedAndPaid(db, orderName);
        validatePaymentReconciled(db, order.get("partner_id"));
    }
}
