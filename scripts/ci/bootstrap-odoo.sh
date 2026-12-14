#!/usr/bin/env bash
# Brings up a fresh Odoo 20 + Postgres stack and seeds it with this repo's
# QA test data. Used by every CI workflow (Playwright/Selenium/API) so the
# "how do you stand up Odoo for testing" logic lives in exactly one place,
# not copy-pasted into three workflow YAML files.
#
# Usage: scripts/ci/bootstrap-odoo.sh
# Expects to be run from the repository root.
set -euo pipefail

COMPOSE_FILE="docker/docker-compose.yml"
ODOO_URL="${ODOO_URL:-http://localhost:8069}"
ODOO_DB="${ODOO_DB:-odoo_qa}"
ADMIN_PASSWORD="${ODOO_PASSWORD:-admin_dev_pw}"

echo "==> Starting Odoo + Postgres containers"
docker compose -f "$COMPOSE_FILE" up -d

echo "==> Waiting for Odoo's HTTP interface to respond"
for _ in $(seq 1 60); do
  if curl -s -o /dev/null -w "%{http_code}" "$ODOO_URL/web/login" | grep -q "200"; then
    echo "    Odoo is responding."
    break
  fi
  sleep 5
done

echo "==> Initializing database '$ODOO_DB' with required modules"
# A fresh container has no databases at all -- this both creates
# odoo_qa and installs everything the seed scripts and test suites
# touch (sale, purchase, crm, stock/accounting, contacts), pulling in
# their own dependencies (account, product, stock_account, etc.).
docker exec odoo20-app odoo \
  -d "$ODOO_DB" \
  -i sale_management,purchase,crm,stock_account,contacts \
  --without-demo=all \
  --stop-after-init

echo "==> Setting the admin user's password"
# A CLI-initialized database's "admin" user login password is not the
# same as admin_passwd (the master/database-management password in
# odoo.conf) -- the seed scripts authenticate as the login user "admin"
# over XML-RPC, so it has to be set explicitly.
cat <<PYEOF | docker exec -i odoo20-app odoo shell -d "$ODOO_DB" --no-http
user = env['res.users'].search([('login', '=', 'admin')], limit=1)
user.write({'password': '${ADMIN_PASSWORD}'})
env.cr.commit()
print("admin password set")
PYEOF

echo "==> Seeding QA companies, users, products and settings"
(
  cd test-data
  pip install -r requirements.txt --quiet
  python seed_all.py
)

echo "==> Odoo is bootstrapped and seeded."
