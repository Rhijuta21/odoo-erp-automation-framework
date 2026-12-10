"""Seeds dedicated test customers and vendors (res.partner)."""
from seed_config import CUSTOMERS, VENDORS


def _seed_partners(client, partners, role_flag):
    ids = {}
    for partner in partners:
        values = {
            "name": partner["name"],
            "email": partner["email"],
            "is_company": partner["is_company"],
            role_flag: True,
        }
        record_id = client.ensure_one(
            "res.partner", [("email", "=", partner["email"])], values
        )
        ids[partner["name"]] = record_id
        print(f"  partner ({role_flag}): {partner['name']} -> id {record_id}")
    return ids


def seed(client):
    customer_ids = _seed_partners(client, CUSTOMERS, "customer_rank")
    vendor_ids = _seed_partners(client, VENDORS, "supplier_rank")
    return customer_ids, vendor_ids
