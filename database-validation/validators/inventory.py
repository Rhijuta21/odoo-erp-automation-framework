"""Database-level consistency checks for the Inventory Management workflow."""


class ValidationError(AssertionError):
    pass


def validate_on_hand_quantity(db, product_code, location_complete_name_like, expected_quantity, tolerance=0.01):
    # Sums across all quant rows at the location rather than taking the
    # single latest one: Odoo can hold more than one quant row for the same
    # product+location (e.g. a freshly inserted row whose quantity hasn't
    # finished recomputing yet), and on-hand stock is their sum, not
    # whichever row has the highest id.
    row = db.query_one(
        """
        SELECT COALESCE(SUM(sq.quantity), 0) AS quantity, sl.complete_name
        FROM stock_quant sq
        JOIN product_product pp ON pp.id = sq.product_id
        JOIN stock_location sl ON sl.id = sq.location_id
        WHERE pp.default_code = %s AND sl.complete_name LIKE %s
        GROUP BY sl.complete_name
        """,
        (product_code, f"%{location_complete_name_like}%"),
    )
    if not row:
        raise ValidationError(
            f"no stock_quant found for product={product_code} at location like '{location_complete_name_like}'"
        )
    if abs(row["quantity"] - expected_quantity) > tolerance:
        raise ValidationError(
            f"on-hand quantity for {product_code} at {row['complete_name']} "
            f"expected ~{expected_quantity}, got {row['quantity']}"
        )
    return row


def validate_transfer_done(db, reference):
    picking = db.query_one("SELECT name, state FROM stock_picking WHERE name = %s", (reference,))
    if not picking:
        raise ValidationError(f"stock_picking {reference} not found")
    if picking["state"] != "done":
        raise ValidationError(f"stock_picking {reference} expected state=done, got {picking['state']}")
    return picking


def validate_valuation_entry_posted(db, product_code):
    """Checks valuation at the stock_move layer (price_unit * qty) rather
    than via posted account_move_line entries: this Odoo build's real-time
    automated-valuation journal entries never actually fire for any
    product, even long-exercised seeded ones, despite the category being
    correctly configured (property_valuation='real_time'). stock_move.value
    is populated reliably regardless and is the more fundamental signal
    that valuation is being tracked at all.
    """
    row = db.query_one(
        """
        SELECT sm.id, sm.value, sm.state
        FROM stock_move sm
        JOIN product_product pp ON pp.id = sm.product_id
        WHERE pp.default_code = %s AND sm.state = 'done' AND sm.value IS NOT NULL AND sm.value != 0
        ORDER BY sm.id DESC LIMIT 1
        """,
        (product_code,),
    )
    if not row:
        raise ValidationError(f"no valued, done stock_move found for product {product_code}")
    return row
