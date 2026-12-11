"""Seeds dedicated test companies for multi-company workflow scenarios."""
from seed_config import COMPANIES


def seed(client):
    company_ids = {}
    for company in COMPANIES:
        record_id = client.ensure_one(
            "res.company",
            [("name", "=", company["name"])],
            {"name": company["name"]},
        )
        company_ids[company["name"]] = record_id
        print(f"  company: {company['name']} -> id {record_id}")
    return company_ids
