"""Enables app-level feature flags needed by the automated workflows
(e.g. CRM's Leads feature, off by default) via res.config.settings."""


def seed(client, company_ids):
    settings_id = client.create(
        "res.config.settings",
        {"group_use_lead": True, "group_stock_multi_locations": True},
    )
    client.execute("res.config.settings", "execute", [settings_id])
    print("  enabled: CRM Leads feature (group_use_lead)")
    print("  enabled: Storage Locations (group_stock_multi_locations)")
