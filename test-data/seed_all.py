"""Idempotent entrypoint: seeds companies, users, partners and products
into the local odoo_qa test database via XML-RPC.

Usage:
    cd test-data
    pip install -r requirements.txt
    python seed_all.py
"""
import json
from pathlib import Path

from odoo_client import OdooClient
from seeders import companies, users, partners, products, settings, inventory


def main():
    client = OdooClient()
    print(f"Connected to {client.url} db={client.db} as uid={client.uid}")

    print("Seeding companies...")
    company_ids = companies.seed(client)

    print("Seeding users...")
    user_ids = users.seed(client, company_ids)

    print("Seeding customers and vendors...")
    customer_ids, vendor_ids = partners.seed(client)

    print("Seeding product categories and products...")
    product_ids = products.seed(client, company_ids)

    print("Applying app settings...")
    settings.seed(client, company_ids)

    print("Seeding opening stock quantities...")
    inventory.seed(client, company_ids, product_ids)

    manifest = {
        "companies": company_ids,
        "users": user_ids,
        "customers": customer_ids,
        "vendors": vendor_ids,
        "products": product_ids,
    }
    manifest_path = Path(__file__).parent / "seed_manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2))
    print(f"\nSeed complete. Record ids written to {manifest_path}")


if __name__ == "__main__":
    main()
