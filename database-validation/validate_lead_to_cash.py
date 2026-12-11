"""Run DB-level consistency checks for a Lead-to-Cash sale order.

Usage:
    python validate_lead_to_cash.py              # validates the most recently confirmed order
    python validate_lead_to_cash.py S00012       # validates a specific order by name
"""
import sys

from db_client import DbClient
from validators.lead_to_cash import validate_full_chain, ValidationError


def most_recent_confirmed_order(db):
    row = db.query_one(
        "SELECT name FROM sale_order WHERE state = 'sale' ORDER BY id DESC LIMIT 1"
    )
    if not row:
        raise SystemExit("No confirmed sale orders found in odoo_qa.")
    return row["name"]


def main():
    db = DbClient()
    order_name = sys.argv[1] if len(sys.argv) > 1 else most_recent_confirmed_order(db)

    print(f"Validating Lead-to-Cash chain for sale order: {order_name}\n")
    try:
        report = validate_full_chain(db, order_name)
    except ValidationError as e:
        print(f"FAIL: {e}")
        sys.exit(1)

    print(f"  PASS  sale_order {report['sale_order']['name']}: state=sale")
    print(f"  PASS  stock_picking {report['stock_picking']['name']}: state=done")
    print(
        f"  PASS  account_move {report['account_move']['name']}: "
        f"state=posted, payment_state={report['account_move']['payment_state']}"
    )
    print(f"  PASS  account_payment {report['account_payment']['name']}: state={report['account_payment']['state']}")
    print("\nAll Lead-to-Cash database consistency checks passed.")


if __name__ == "__main__":
    main()
