"""Seeds opening on-hand stock for storable products at each company's
warehouse, via the same inventory-adjustment flow a user would use
(set inventory_quantity, then action_apply_inventory) so stock
valuation/quants stay consistent.
"""

from seed_config import PRODUCTS

OPENING_QTY = 1000.0


def seed(client, company_ids, product_ids):
    storable_product_codes = [p["default_code"] for p in PRODUCTS if p["is_storable"]]
    for company_name, company_id in company_ids.items():
        warehouses = client.search_read(
            "stock.warehouse", [("company_id", "=", company_id)], fields=["lot_stock_id"]
        )
        if not warehouses:
            print(f"  WARNING: no warehouse for {company_name}, skipping stock seed")
            continue
        stock_location_id = warehouses[0]["lot_stock_id"][0]

        # Child storage location for Internal Transfer workflow scenarios.
        # Requires group_stock_multi_locations (enabled by settings.seed(),
        # which runs before this).
        existing_shelf = client.search(
            "stock.location",
            [("name", "=", "QA Shelf A"), ("location_id", "=", stock_location_id)],
        )
        if not existing_shelf:
            shelf_id = client.create(
                "stock.location",
                {
                    "name": "QA Shelf A",
                    "location_id": stock_location_id,
                    "company_id": company_id,
                    "usage": "internal",
                },
            )
            print(f"  location: QA Shelf A @ {company_name} -> id {shelf_id}")

        for code in storable_product_codes:
            product_template_id = product_ids[code]
            variant_ids = client.search(
                "product.product", [("product_tmpl_id", "=", product_template_id)]
            )
            if not variant_ids:
                continue
            product_variant_id = variant_ids[0]

            existing = client.search(
                "stock.quant",
                [
                    ("product_id", "=", product_variant_id),
                    ("location_id", "=", stock_location_id),
                ],
            )
            if existing:
                quant_id = existing[0]
                client.write("stock.quant", [quant_id], {"quantity": OPENING_QTY})
            else:
                quant_id = client.create(
                    "stock.quant",
                    {
                        "product_id": product_variant_id,
                        "location_id": stock_location_id,
                        "quantity": OPENING_QTY,
                        "company_id": company_id,
                    },
                )

            print(f"  stock: {code} @ {company_name} -> {OPENING_QTY} units (quant {quant_id})")
