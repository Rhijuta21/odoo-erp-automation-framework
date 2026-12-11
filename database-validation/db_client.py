"""Read-only PostgreSQL connection for validating Odoo business state
directly at the database layer (accounting/stock consistency checks).

Never point this at a production database -- it is designed for the
disposable local odoo_qa instance only.
"""
import os

import psycopg2
import psycopg2.extras
from dotenv import load_dotenv

load_dotenv()


class DbClient:
    def __init__(self):
        self.conn = psycopg2.connect(
            host=os.environ.get("PG_HOST", "localhost"),
            port=os.environ.get("PG_PORT", "5432"),
            dbname=os.environ.get("PG_DB", "odoo_qa"),
            user=os.environ.get("PG_USER", "odoo"),
            password=os.environ.get("PG_PASSWORD", "odoo_dev_pw"),
        )
        self.conn.set_session(readonly=True, autocommit=True)

    def query_one(self, sql, params=None):
        with self.conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            cur.execute(sql, params or ())
            return cur.fetchone()

    def query_all(self, sql, params=None):
        with self.conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            cur.execute(sql, params or ())
            return cur.fetchall()

    def close(self):
        self.conn.close()
