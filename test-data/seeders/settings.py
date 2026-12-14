"""Enables app-level feature flags needed by the automated workflows
(e.g. CRM's Leads feature, off by default) via res.config.settings."""
from seed_config import PO_DOUBLE_VALIDATION_AMOUNT


def seed(client, company_ids):
    settings_id = client.create(
        "res.config.settings",
        {"group_use_lead": True, "group_stock_multi_locations": True},
    )
    client.execute("res.config.settings", "execute", [settings_id])
    print("  enabled: CRM Leads feature (group_use_lead)")
    print("  enabled: Storage Locations (group_stock_multi_locations)")

    # po_double_validation/po_double_validation_amount live directly on
    # res.company (res.config.settings just proxies them), and aren't
    # reachable through the wizard without "Settings" access -- write them
    # straight onto the company instead.
    client.write(
        "res.company",
        [company_ids["QA Prime Inc"]],
        {"po_double_validation": "two_step", "po_double_validation_amount": PO_DOUBLE_VALIDATION_AMOUNT},
    )
    print(f"  enabled: Purchase Order double validation (QA Prime Inc, threshold={PO_DOUBLE_VALIDATION_AMOUNT})")
