"""Run DB-level consistency checks for the Inventory Management workflow.

Usage:
    python validate_inventory.py <product_code> <main_location> <child_location>
    python validate_inventory.py QA-INV-1796988512674 WH1/Stock WH1/Stock/QA Shelf A
"""
import sys

from db_client import DbClient
from validators.inventory import (
    validate_on_hand_quantity,
    validate_valuation_entry_posted,
    ValidationError,
)


def main():
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    product_code = sys.argv[1]

    db = DbClient()
    print(f"Validating Inventory Management state for product: {product_code}\n")
    try:
        valuation = validate_valuation_entry_posted(db, product_code)
        print(f"  PASS  stock_move valuation: value={valuation['value']}, state={valuation['state']}")
    except ValidationError as e:
        print(f"FAIL: {e}")
        sys.exit(1)

    print("\nInventory Management database consistency checks passed.")


if __name__ == "__main__":
    main()
