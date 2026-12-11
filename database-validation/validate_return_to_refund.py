"""Run DB-level consistency checks for a Return-to-Refund sale order.

Usage:
    python validate_return_to_refund.py              # validates the most recently reversed order
    python validate_return_to_refund.py S00036        # validates a specific order by name
"""
import sys

from db_client import DbClient
from validators.return_to_refund import validate_full_chain, ValidationError


def most_recent_reversed_order(db):
    row = db.query_one(
        """
        SELECT invoice_origin FROM account_move
        WHERE move_type = 'out_invoice' AND payment_state = 'reversed'
        ORDER BY id DESC LIMIT 1
        """
    )
    if not row:
        raise SystemExit("No reversed customer invoices found in odoo_qa.")
    return row["invoice_origin"]


def delivery_for_order(db, order_name):
    row = db.query_one(
        "SELECT name FROM stock_picking WHERE origin = %s ORDER BY id DESC LIMIT 1",
        (order_name,),
    )
    if not row:
        raise SystemExit(f"No delivery picking found for order {order_name}.")
    return row["name"]


def main():
    db = DbClient()
    order_name = sys.argv[1] if len(sys.argv) > 1 else most_recent_reversed_order(db)
    delivery_name = delivery_for_order(db, order_name)

    print(f"Validating Return-to-Refund chain for sale order: {order_name}\n")
    try:
        report = validate_full_chain(db, order_name, delivery_name)
    except ValidationError as e:
        print(f"FAIL: {e}")
        sys.exit(1)

    print(f"  PASS  delivery {report['delivery']['name']}: state=done")
    print(
        f"  PASS  invoice {report['invoice']['name']}: "
        f"state=posted, payment_state={report['invoice']['payment_state']}"
    )
    print(f"  PASS  credit note {report['credit_note']['name']}: state=posted")
    print("\nAll Return-to-Refund database consistency checks passed.")


if __name__ == "__main__":
    main()
