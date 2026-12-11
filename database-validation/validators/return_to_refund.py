"""Database-level consistency checks for the Return-to-Refund workflow."""


class ValidationError(AssertionError):
    pass


def validate_delivery_done(db, order_name):
    picking = db.query_one(
        "SELECT id, name, state FROM stock_picking WHERE origin = %s ORDER BY id DESC LIMIT 1",
        (order_name,),
    )
    if not picking:
        raise ValidationError(f"no stock_picking found with origin={order_name}")
    if picking["state"] != "done":
        raise ValidationError(f"stock_picking {picking['name']} expected state=done, got {picking['state']}")
    return picking


def validate_return_done(db, delivery_name):
    """The return picking's origin is "Return of <delivery name>", not the
    sale order name -- look it up by the delivery's own reference."""
    picking = db.query_one(
        "SELECT id, name, state FROM stock_picking WHERE origin = %s ORDER BY id DESC LIMIT 1",
        (f"Return of {delivery_name}",),
    )
    if not picking:
        raise ValidationError(f"no return stock_picking found for delivery={delivery_name}")
    if picking["state"] != "done":
        raise ValidationError(f"return picking {picking['name']} expected state=done, got {picking['state']}")
    return picking


def validate_invoice_posted_and_reversed(db, order_name):
    invoice = db.query_one(
        """
        SELECT id, name, state, payment_state, move_type, amount_total FROM account_move
        WHERE invoice_origin = %s AND move_type = 'out_invoice'
        ORDER BY id DESC LIMIT 1
        """,
        (order_name,),
    )
    if not invoice:
        raise ValidationError(f"no customer invoice found with invoice_origin={order_name}")
    if invoice["state"] != "posted":
        raise ValidationError(f"invoice {invoice['name']} expected state=posted, got {invoice['state']}")
    if invoice["payment_state"] != "reversed":
        raise ValidationError(
            f"invoice {invoice['name']} expected payment_state=reversed, got {invoice['payment_state']}"
        )
    return invoice


def validate_credit_note_posted(db, invoice_id):
    """A credit note is an account_move with move_type='out_refund' pointing
    back at the original invoice via reversed_entry_id."""
    credit_note = db.query_one(
        """
        SELECT id, name, state, move_type, amount_total FROM account_move
        WHERE reversed_entry_id = %s AND move_type = 'out_refund'
        ORDER BY id DESC LIMIT 1
        """,
        (invoice_id,),
    )
    if not credit_note:
        raise ValidationError(f"no credit note found reversing invoice id={invoice_id}")
    if credit_note["state"] != "posted":
        raise ValidationError(f"credit note {credit_note['name']} expected state=posted, got {credit_note['state']}")
    return credit_note


def validate_full_chain(db, order_name, delivery_name):
    delivery = validate_delivery_done(db, order_name)
    validate_return_done(db, delivery_name)
    invoice = validate_invoice_posted_and_reversed(db, order_name)
    credit_note = validate_credit_note_posted(db, invoice["id"])
    return {"delivery": delivery, "invoice": invoice, "credit_note": credit_note}
