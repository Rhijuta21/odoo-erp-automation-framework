"""Run DB-level consistency checks for a pair of Approval Workflow purchase orders.

Usage:
    python validate_approval_workflow.py <below_threshold_order> <above_threshold_order>
    python validate_approval_workflow.py P00013 P00014
"""
import sys

from db_client import DbClient
from validators.approval_workflow import validate_purchase_order_state, ValidationError


def main():
    if len(sys.argv) < 3:
        raise SystemExit(__doc__)
    below_order, above_order = sys.argv[1], sys.argv[2]

    db = DbClient()
    print(f"Validating Approval Workflow states for {below_order} (below threshold) "
          f"and {above_order} (above threshold, required approval)\n")
    try:
        validate_purchase_order_state(db, below_order, "purchase")
        print(f"  PASS  {below_order}: state=purchase (no approval required)")
        validate_purchase_order_state(db, above_order, "purchase")
        print(f"  PASS  {above_order}: state=purchase (approved after To Approve)")
    except ValidationError as e:
        print(f"FAIL: {e}")
        sys.exit(1)

    print("\nAll Approval Workflow database consistency checks passed.")


if __name__ == "__main__":
    main()
