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


def seed(client):
    category_ids = _seed_categories(client)

    # Costing method lives on product.category in modern Odoo; apply per
    # product's requested costing method to its category.
    for product in PRODUCTS:
        if product["category"] and product.get("costing_method"):
            cat_id = category_ids[product["category"]]
            client.write("product.category", [cat_id], {"property_cost_method": product["costing_method"]})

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
