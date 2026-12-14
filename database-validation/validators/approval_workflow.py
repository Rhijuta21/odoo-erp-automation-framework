"""Database-level consistency checks for the Approval Workflow."""


class ValidationError(AssertionError):
    pass


def validate_purchase_order_state(db, order_name, expected_state):
    order = db.query_one(
        "SELECT id, name, state, amount_total FROM purchase_order WHERE name = %s",
        (order_name,),
    )
    if not order:
        raise ValidationError(f"purchase_order {order_name} not found")
    if order["state"] != expected_state:
        raise ValidationError(
            f"purchase_order {order_name} expected state={expected_state}, got {order['state']}"
        )
    return order
