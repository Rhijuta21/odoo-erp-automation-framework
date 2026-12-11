import { Client } from "pg";

export function createDbClient(): Client {
  return new Client({
    host: process.env.PG_HOST ?? "localhost",
    port: Number(process.env.PG_PORT ?? 5433),
    database: process.env.PG_DB ?? "odoo_qa",
    user: process.env.PG_USER ?? "odoo",
    password: process.env.PG_PASSWORD ?? "odoo_dev_pw",
  });
}
