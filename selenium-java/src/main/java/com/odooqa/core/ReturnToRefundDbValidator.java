package com.odooqa.core;

import java.sql.SQLException;
import java.util.Map;

/** Database-level consistency checks for the Return-to-Refund workflow,
 * mirroring database-validation/validators/return_to_refund.py. */
public final class ReturnToRefundDbValidator {
    private ReturnToRefundDbValidator() {
    }

    public static Map<String, Object> validateDeliveryDone(DbClient db, String orderName) throws SQLException {
        Map<String, Object> picking = db.queryOne(
                "SELECT id, name, state FROM stock_picking WHERE origin = ? ORDER BY id DESC LIMIT 1", orderName);
        if (picking == null) {
            throw new AssertionError("no stock_picking found with origin=" + orderName);
        }
        if (!"done".equals(picking.get("state"))) {
            throw new AssertionError("stock_picking " + picking.get("name") + " expected state=done, got " + picking.get("state"));
        }
        return picking;
    }

    /** The return picking's origin is "Return of <delivery name>", not the
     * sale order name -- look it up by the delivery's own reference. */
    public static Map<String, Object> validateReturnDone(DbClient db, String deliveryName) throws SQLException {
        Map<String, Object> picking = db.queryOne(
                "SELECT id, name, state FROM stock_picking WHERE origin = ? ORDER BY id DESC LIMIT 1",
                "Return of " + deliveryName);
        if (picking == null) {
            throw new AssertionError("no return stock_picking found for delivery=" + deliveryName);
        }
        if (!"done".equals(picking.get("state"))) {
            throw new AssertionError("return picking " + picking.get("name") + " expected state=done, got " + picking.get("state"));
        }
        return picking;
    }

    public static Map<String, Object> validateInvoicePostedAndReversed(DbClient db, String orderName) throws SQLException {
        Map<String, Object> invoice = db.queryOne(
                "SELECT id, name, state, payment_state, move_type, amount_total FROM account_move "
                        + "WHERE invoice_origin = ? AND move_type = 'out_invoice' ORDER BY id DESC LIMIT 1",
                orderName);
        if (invoice == null) {
            throw new AssertionError("no customer invoice found with invoice_origin=" + orderName);
        }
        if (!"posted".equals(invoice.get("state"))) {
            throw new AssertionError("invoice " + invoice.get("name") + " expected state=posted, got " + invoice.get("state"));
        }
        if (!"reversed".equals(invoice.get("payment_state"))) {
            throw new AssertionError("invoice " + invoice.get("name") + " expected payment_state=reversed, got " + invoice.get("payment_state"));
        }
        return invoice;
    }

    /** A credit note is an account_move with move_type='out_refund' pointing
     * back at the original invoice via reversed_entry_id. */
    public static Map<String, Object> validateCreditNotePosted(DbClient db, Object invoiceId) throws SQLException {
        Map<String, Object> creditNote = db.queryOne(
                "SELECT id, name, state, move_type, amount_total FROM account_move "
                        + "WHERE reversed_entry_id = ? AND move_type = 'out_refund' ORDER BY id DESC LIMIT 1",
                invoiceId);
        if (creditNote == null) {
            throw new AssertionError("no credit note found reversing invoice id=" + invoiceId);
        }
        if (!"posted".equals(creditNote.get("state"))) {
            throw new AssertionError("credit note " + creditNote.get("name") + " expected state=posted, got " + creditNote.get("state"));
        }
        return creditNote;
    }
}
