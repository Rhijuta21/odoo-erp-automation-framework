"""Seeds dedicated test users with role-specific group membership.

Group labels in seed_config.py are best-effort matches against Odoo's
res.groups display names (varies slightly by version/localization), so
a miss is logged as a warning rather than failing the whole run.
"""
from seed_config import USERS, DEFAULT_PASSWORD


def _find_group_id(client, label):
    name_part = label.split("/")[-1].strip()
    matches = client.search_read(
        "res.groups", [("name", "=ilike", name_part)], fields=["id", "full_name"]
    )
    if not matches:
        matches = client.search_read(
            "res.groups", [("name", "ilike", name_part)], fields=["id", "full_name"]
        )
    return matches[0]["id"] if matches else None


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
