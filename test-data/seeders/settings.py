"""Enables app-level feature flags needed by the automated workflows
(e.g. CRM's Leads feature, off by default) via res.config.settings."""


def seed(client, company_ids):
    settings_id = client.create("res.config.settings", {"group_use_lead": True})
    client.execute("res.config.settings", "execute", [settings_id])
    print("  enabled: CRM Leads feature (group_use_lead)")

    prime_company_id = company_ids["QA Prime Inc"]
    admin_ids = client.search("res.users", [("login", "=", "admin")])
    if admin_ids:
        client.write("res.users", admin_ids, {"company_id": prime_company_id})
        print(f"  admin default company -> QA Prime Inc (id {prime_company_id})")
