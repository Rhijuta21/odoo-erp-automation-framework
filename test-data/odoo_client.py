"""Thin XML-RPC client wrapper for seeding Odoo test data.

Never point this at a production instance — it is designed for the
disposable local `odoo_qa` database only (see docker/docker-compose.yml).
"""
import os
import xmlrpc.client
from dotenv import load_dotenv

load_dotenv()


class OdooClient:
    def __init__(self):
        self.url = os.environ["ODOO_URL"]
        self.db = os.environ["ODOO_DB"]
        self.username = os.environ["ODOO_USERNAME"]
        self.password = os.environ["ODOO_PASSWORD"]

        common = xmlrpc.client.ServerProxy(f"{self.url}/xmlrpc/2/common")
        self.uid = common.authenticate(self.db, self.username, self.password, {})
        if not self.uid:
            raise RuntimeError(
                f"Authentication failed for {self.username} on db '{self.db}' at {self.url}"
            )
        self.models = xmlrpc.client.ServerProxy(f"{self.url}/xmlrpc/2/object")

    def execute(self, model, method, *args, **kwargs):
        return self.models.execute_kw(
            self.db, self.uid, self.password, model, method, list(args), kwargs
        )

    def search(self, model, domain, **kwargs):
        return self.execute(model, "search", domain, **kwargs)

    def search_read(self, model, domain, fields=None, **kwargs):
        return self.execute(model, "search_read", domain, fields or [], **kwargs)

    def create(self, model, values):
        return self.execute(model, "create", [values])[0]

    def write(self, model, ids, values):
        return self.execute(model, "write", ids, values)

    def ensure_one(self, model, domain, values):
        """Idempotent upsert: find a record matching domain, else create it
        with values merged in. Returns the record id."""
        found = self.search(model, domain)
        if found:
            record_id = found[0]
            self.write(model, [record_id], values)
            return record_id
        return self.create(model, {**values, **_domain_as_values(domain)})


def _domain_as_values(domain):
    """Pull simple ('field', '=', value) leaves out of a domain so they're
    included on creation (search domains don't imply field values otherwise)."""
    values = {}
    for leaf in domain:
        if isinstance(leaf, (list, tuple)) and len(leaf) == 3 and leaf[1] == "=":
            field, _, value = leaf
            values.setdefault(field, value)
    return values
