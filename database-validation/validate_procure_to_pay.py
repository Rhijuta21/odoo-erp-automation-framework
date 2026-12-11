"""Run DB-level consistency checks for a Procure-to-Pay purchase order.

Usage:
    python validate_procure_to_pay.py              # validates the most recently confirmed order
    python validate_procure_to_pay.py P00006       # validates a specific order by name
"""
import sys

from db_client import DbClient
from validators.procure_to_pay import validate_full_chain, ValidationError


def most_recent_confirmed_order(db):
    row = db.query_one(
        "SELECT name FROM purchase_order WHERE state = 'purchase' ORDER BY id DESC LIMIT 1"
    )
    if not row:
        raise SystemExit("No confirmed purchase orders found in odoo_qa.")
    return row["name"]


def main():
    db = DbClient()
    order_name = sys.argv[1] if len(sys.argv) > 1 else most_recent_confirmed_order(db)

    print(f"Validating Procure-to-Pay chain for purchase order: {order_name}\n")
    try:
        report = validate_full_chain(db, order_name)
    except ValidationError as e:
        print(f"FAIL: {e}")
        sys.exit(1)

    print(f"  PASS  purchase_order {report['purchase_order']['name']}: state=purchase")
    print(f"  PASS  stock_picking {report['stock_picking']['name']}: state=done")
    print(
        f"  PASS  account_move {report['account_move']['name']}: "
        f"state=posted, payment_state={report['account_move']['payment_state']}"
    )
    print(f"  PASS  account_payment {report['account_payment']['name']}: state={report['account_payment']['state']}")
    print("\nAll Procure-to-Pay database consistency checks passed.")


if __name__ == "__main__":
    main()
