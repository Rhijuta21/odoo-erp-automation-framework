"""Database-level consistency checks for the Lead-to-Cash workflow.

These checks validate business *state*, not just that UI actions
clicked without error -- a sale order can look "done" on screen while
the underlying accounting/stock records are inconsistent.
"""


class ValidationError(AssertionError):
    pass


def validate_sale_order_confirmed(db, order_name):
    order = db.query_one(
        "SELECT name, state, partner_id FROM sale_order WHERE name = %s", (order_name,)
    )
    if not order:
        raise ValidationError(f"sale_order {order_name} not found")
    if order["state"] != "sale":
        raise ValidationError(f"sale_order {order_name} expected state=sale, got {order['state']}")
    return order


def validate_delivery_done(db, order_name):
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


def validate_invoice_posted_and_paid(db, order_name):
    invoice = db.query_one(
        """
        SELECT name, state, payment_state, move_type
        FROM account_move
        WHERE invoice_origin = %s AND move_type = 'out_invoice'
        ORDER BY id DESC LIMIT 1
        """,
        (order_name,),
    )
    if not invoice:
        raise ValidationError(f"no customer invoice found with invoice_origin={order_name}")
    if invoice["state"] != "posted":
        raise ValidationError(f"invoice {invoice['name']} expected state=posted, got {invoice['state']}")
    if invoice["payment_state"] not in ("paid", "in_payment"):
        raise ValidationError(
            f"invoice {invoice['name']} expected payment_state=paid, got {invoice['payment_state']}"
        )
    return invoice


def validate_payment_reconciled(db, partner_id):
    payment = db.query_one(
        """
        SELECT name, state, amount
        FROM account_payment
        WHERE partner_id = %s
        ORDER BY id DESC LIMIT 1
        """,
        (partner_id,),
    )
    if not payment:
        raise ValidationError(f"no account_payment found for partner_id={partner_id}")
    if payment["state"] not in ("paid", "reconciled"):
        raise ValidationError(
            f"payment {payment['name']} expected state in (paid, reconciled), got {payment['state']}"
        )
    return payment


def validate_full_chain(db, order_name):
    """Runs every check in sequence and returns a report dict.
    Raises ValidationError on the first failing check."""
    order = validate_sale_order_confirmed(db, order_name)
    picking = validate_delivery_done(db, order_name)
    invoice = validate_invoice_posted_and_paid(db, order_name)
    payment = validate_payment_reconciled(db, order["partner_id"])
    return {
        "sale_order": order,
        "stock_picking": picking,
        "account_move": invoice,
        "account_payment": payment,
    }
