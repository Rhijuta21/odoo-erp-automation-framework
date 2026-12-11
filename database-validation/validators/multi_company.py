"""Database-level consistency checks for the Multi-Company workflow."""


class ValidationError(AssertionError):
    pass


def validate_order_company(db, order_name, expected_company_name):
    order = db.query_one(
        """
        SELECT so.id, so.name, so.state, rc.name AS company_name
        FROM sale_order so
        JOIN res_company rc ON rc.id = so.company_id
        WHERE so.name = %s
        """,
        (order_name,),
    )
    if not order:
        raise ValidationError(f"sale_order {order_name} not found")
    if order["company_name"] != expected_company_name:
        raise ValidationError(
            f"sale_order {order_name} expected company={expected_company_name}, got {order['company_name']}"
        )
    return order


def validate_delivery_warehouse_company(db, order_name, expected_warehouse_code):
    """The warehouse Odoo auto-assigns to a confirmed order's delivery must
    belong to the same company as the order itself -- cross-company
    warehouse assignment would be a real data-isolation bug."""
    picking = db.query_one(
        """
        SELECT sp.id, sp.name, sw.code AS warehouse_code
        FROM stock_picking sp
        JOIN stock_picking_type spt ON spt.id = sp.picking_type_id
        JOIN stock_warehouse sw ON sw.id = spt.warehouse_id
        WHERE sp.origin = %s
        ORDER BY sp.id DESC LIMIT 1
        """,
        (order_name,),
    )
    if not picking:
        raise ValidationError(f"no stock_picking found with origin={order_name}")
    if picking["warehouse_code"] != expected_warehouse_code:
        raise ValidationError(
            f"delivery for {order_name} expected warehouse={expected_warehouse_code}, "
            f"got {picking['warehouse_code']}"
        )
    return picking
