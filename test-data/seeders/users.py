"""Seeds dedicated test users with role-specific group membership.

Group labels in seed_config.py are best-effort matches against Odoo's
res.groups display names (varies slightly by version/localization), so
a miss is logged as a warning rather than failing the whole run.
"""
from seed_config import USERS, DEFAULT_PASSWORD


_GROUPS_CACHE = None


def _find_group_id(client, label):
    # Matching on just the trailing "/ Administrator" segment is ambiguous
    # -- many categories (Sales, Inventory, Accounting, Purchase, ...)
    # share that same child name, so a partial match silently grabbed
    # whichever one search_read happened to return first. Match the full
    # "Category / Name" label instead, normalized to ignore spacing.
    global _GROUPS_CACHE
    if _GROUPS_CACHE is None:
        _GROUPS_CACHE = client.search_read("res.groups", [], fields=["id", "full_name"])

    target = label.replace(" ", "").lower()
    for group in _GROUPS_CACHE:
        full_name = group.get("full_name") or ""
        if full_name.replace(" ", "").lower() == target:
            return group["id"]
    return None


def seed(client, company_ids):
    user_ids = {}
    for user in USERS:
        company_id = company_ids[user["company"]]
        group_ids = []
        for label in user["groups"]:
            gid = _find_group_id(client, label)
            if gid:
                group_ids.append(gid)
            else:
                print(f"  WARNING: group not found for label '{label}', skipping")

        values = {
            "name": user["name"],
            "login": user["login"],
            "email": user["login"],
            "password": DEFAULT_PASSWORD,
            "company_id": company_id,
            "company_ids": [(6, 0, [company_id])],
        }
        if group_ids:
            values["group_ids"] = [(6, 0, group_ids)]

        record_id = client.ensure_one("res.users", [("login", "=", user["login"])], values)
        user_ids[user["login"]] = record_id
        print(f"  user: {user['login']} -> id {record_id}")
    return user_ids
