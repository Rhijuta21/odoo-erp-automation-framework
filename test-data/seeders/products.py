"""Seeds product categories (with costing method) and test products."""
from seed_config import PRODUCT_CATEGORIES, PRODUCTS


def _seed_categories(client):
    category_ids = {}
    for category in PRODUCT_CATEGORIES:
        record_id = client.ensure_one(
            "product.category", [("name", "=", category["name"])], {"name": category["name"]}
        )
        category_ids[category["name"]] = record_id
        print(f"  category: {category['name']} -> id {record_id}")
    return category_ids


def seed(client, company_ids):
    category_ids = _seed_categories(client)

    # property_cost_method/property_valuation are company-dependent
    # (ir.property) fields -- writing them without a company context
    # stores the value against whichever company the session's current
    # user happens to be on, not every company that needs it. Write once
    # per company explicitly.
    for product in PRODUCTS:
        if product["category"] and product.get("costing_method"):
            cat_id = category_ids[product["category"]]
            for company_id in company_ids.values():
                client.execute(
                    "product.category",
                    "write",
                    [cat_id],
                    {"property_cost_method": product["costing_method"], "property_valuation": "real_time"},
                    context={"force_company": company_id, "allowed_company_ids": [company_id]},
                )

    product_ids = {}
    for product in PRODUCTS:
        values = {
            "name": product["name"],
            "default_code": product["default_code"],
            "list_price": product["list_price"],
            "standard_price": product["standard_price"],
            "type": product["type"],
        }
        if product["is_storable"]:
            values["is_storable"] = True
        if product["category"]:
            values["categ_id"] = category_ids[product["category"]]

        record_id = client.ensure_one(
            "product.template", [("default_code", "=", product["default_code"])], values
        )
        product_ids[product["default_code"]] = record_id
        print(f"  product: {product['name']} ({product['default_code']}) -> id {record_id}")
    return product_ids
