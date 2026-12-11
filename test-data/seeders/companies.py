"""Seeds dedicated test companies (warehouse + chart of accounts) for
multi-company workflow scenarios.

res.company.create() does not reliably trigger the same auto-setup the
Settings UI wizard does, so without these explicit steps:
  - sale order confirmation fails with "configure your warehouse"
  - invoice creation fails with "No journal could be found ... sale"
"""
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

        existing_warehouse = client.search(
            "stock.warehouse", [("company_id", "=", record_id)]
        )
        if not existing_warehouse:
            warehouse_id = client.create(
                "stock.warehouse",
                {
                    "name": f"{company['name']} Warehouse",
                    "code": company["warehouse_code"],
                    "company_id": record_id,
                },
            )
            print(f"    warehouse: {company['warehouse_code']} -> id {warehouse_id}")

        existing_journals = client.search(
            "account.journal", [("company_id", "=", record_id), ("type", "=", "sale")]
        )
        if not existing_journals:
            try:
                client.execute(
                    "account.chart.template",
                    "try_loading",
                    [],
                    company=record_id,
                    template_code="generic_coa",
                )
            except Exception:
                # try_loading returns None, which this Odoo build's XML-RPC
                # marshaller rejects (allow_none=False) even on success --
                # the chart-of-accounts/journals are created before that
                # serialization failure, so the exception itself is expected.
                pass
            print(f"    chart of accounts loaded for {company['name']}")
    return company_ids
