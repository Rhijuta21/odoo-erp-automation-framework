package com.odooqa.core;

import java.sql.SQLException;
import java.util.Map;

/** Database-level consistency checks for the Approval Workflow,
 * mirroring database-validation/validators/approval_workflow.py. */
public final class ApprovalWorkflowDbValidator {
    private ApprovalWorkflowDbValidator() {
    }

    public static Map<String, Object> validatePurchaseOrderState(DbClient db, String orderName, String expectedState) throws SQLException {
        Map<String, Object> order = db.queryOne(
                "SELECT id, name, state, amount_total FROM purchase_order WHERE name = ?", orderName);
        if (order == null) {
            throw new AssertionError("purchase_order " + orderName + " not found");
        }
        if (!expectedState.equals(order.get("state"))) {
            throw new AssertionError("purchase_order " + orderName + " expected state=" + expectedState
                    + ", got " + order.get("state"));
        }
        return order;
    }
}
