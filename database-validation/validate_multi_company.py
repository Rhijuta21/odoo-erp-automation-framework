"""Run DB-level consistency checks for a pair of Multi-Company sale orders.

Usage:
    python validate_multi_company.py <prime_order> <secondary_order>
    python validate_multi_company.py S00060 S00061
"""
import sys

from db_client import DbClient
from validators.multi_company import (
    validate_order_company,
    validate_delivery_warehouse_company,
    ValidationError,
)


def main():
    if len(sys.argv) < 3:
        raise SystemExit(__doc__)
    prime_order, secondary_order = sys.argv[1], sys.argv[2]

    db = DbClient()
    print(f"Validating Multi-Company scoping for {prime_order} (QA Prime Inc) "
          f"and {secondary_order} (QA Secondary Ltd)\n")
    try:
        validate_order_company(db, prime_order, "QA Prime Inc")
        print(f"  PASS  {prime_order}: company=QA Prime Inc")
        validate_order_company(db, secondary_order, "QA Secondary Ltd")
        print(f"  PASS  {secondary_order}: company=QA Secondary Ltd")
        validate_delivery_warehouse_company(db, prime_order, "WH1")
        print(f"  PASS  {prime_order}: delivery warehouse=WH1")
        validate_delivery_warehouse_company(db, secondary_order, "WH2")
        print(f"  PASS  {secondary_order}: delivery warehouse=WH2")
    except ValidationError as e:
        print(f"FAIL: {e}")
        sys.exit(1)

    print("\nAll Multi-Company database consistency checks passed.")


if __name__ == "__main__":
    main()
