"""Database-level consistency checks for the Procure-to-Pay workflow."""


class ValidationError(AssertionError):
    pass


def validate_purchase_order_confirmed(db, order_name):
    order = db.query_one(
        "SELECT name, state, partner_id FROM purchase_order WHERE name = %s", (order_name,)
    )
    if not order:
        raise ValidationError(f"purchase_order {order_name} not found")
    if order["state"] != "purchase":
        raise ValidationError(f"purchase_order {order_name} expected state=purchase, got {order['state']}")
    return order


def validate_receipt_done(db, order_name):
    picking = db.query_one(
        "SELECT name, state FROM stock_picking WHERE origin = %s ORDER BY id DESC LIMIT 1",
        (order_name,),
    )
    if not picking:
        raise ValidationError(f"no stock_picking found with origin={order_name}")
    if picking["state"] != "done":
        raise ValidationError(
            f"stock_picking {picking['name']} expected state=done, got {picking['state']}"
        )
    return picking


def validate_bill_posted_and_paid(db, order_name):
    bill = db.query_one(
        """
        SELECT name, state, payment_state
        FROM account_move
        WHERE invoice_origin = %s AND move_type = 'in_invoice'
        ORDER BY id DESC LIMIT 1
        """,
        (order_name,),
    )
    if not bill:
        raise ValidationError(f"no vendor bill found with invoice_origin={order_name}")
    if bill["state"] != "posted":
        raise ValidationError(f"bill {bill['name']} expected state=posted, got {bill['state']}")
    if bill["payment_state"] not in ("paid", "in_payment"):
        raise ValidationError(
            f"bill {bill['name']} expected payment_state=paid, got {bill['payment_state']}"
        )
    return bill


def validate_payment_reconciled(db, partner_id):
    payment = db.query_one(
        """
        SELECT name, state, amount
        FROM account_payment
        WHERE partner_id = %s AND payment_type = 'outbound'
        ORDER BY id DESC LIMIT 1
        """,
        (partner_id,),
    )
    if not payment:
        raise ValidationError(f"no outbound account_payment found for partner_id={partner_id}")
    if payment["state"] not in ("paid", "reconciled"):
        raise ValidationError(
            f"payment {payment['name']} expected state in (paid, reconciled), got {payment['state']}"
        )
    return payment


def validate_full_chain(db, order_name):
    order = validate_purchase_order_confirmed(db, order_name)
    picking = validate_receipt_done(db, order_name)
    bill = validate_bill_posted_and_paid(db, order_name)
    payment = validate_payment_reconciled(db, order["partner_id"])
    return {
        "purchase_order": order,
        "stock_picking": picking,
        "account_move": bill,
        "account_payment": payment,
    }
