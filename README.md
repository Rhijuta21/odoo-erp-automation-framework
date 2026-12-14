# Odoo ERP – End-to-End Automation Framework

Enterprise-style QA automation portfolio project targeting **Odoo 20.0 Community Edition**,
covering UI automation (Selenium Java + Playwright TypeScript), API testing, database
validation, and AI-agentic exploratory testing.

> Built against a disposable local Docker instance with dedicated test data only.
> No production systems or real customer data are ever used.

## Stack

| Layer | Technology |
|---|---|
| Application Under Test | Odoo 20.0 Community (Docker `odoo:20.0`) |
| Database | PostgreSQL 16 |
| UI Automation #1 | Selenium WebDriver 4 + Java 17 + TestNG + Maven |
| UI Automation #2 | Playwright + TypeScript |
| API Testing | REST Assured (Java) + Playwright `APIRequestContext` (TS) |
| DB Validation | PostgreSQL assertions (accounting / stock / reconciliation) |
| AI Agentic Testing | Anthropic Claude (provider-abstracted) |
| Reporting | Allure |
| CI/CD | GitHub Actions |

## Project Structure

```
docker/                     Docker Compose for Odoo 20 + Postgres 16
test-data/                  XML-RPC/ORM seed scripts (idempotent)
selenium-java/               Selenium + TestNG + Maven framework
playwright-typescript/      Playwright + TS framework
ai-agentic-testing/         Claude-backed natural-language test agent
api-tests/                  API-level test suites
database-validation/        DB-level assertion helpers
test-cases/                 Manual-style test case documentation
docs/interview-preparation/ Interview prep docs (architecture, Q&A, etc.)
.github/workflows/          CI pipelines
```

## Business Workflows Covered

1. Lead-to-Cash (CRM → Sales → Delivery → Invoice → Payment)
2. Procure-to-Pay (Vendor → RFQ/PO → Receipt → Bill → Payment)
3. Inventory Management (Product → Stock → Valuation)
4. Return-to-Refund (Return → Credit Note → Refund)
5. Multi-Company (Isolation, roles, company-specific reporting)
6. Approval Workflow (Submission → Review → Approve/Reject → Audit trail)

## Local Setup

### 1. Start Odoo + PostgreSQL

```bash
cd docker
docker compose up -d
```

Odoo will be available at http://localhost:8069 (create the test database
`odoo_qa` on first run).

### 2. Create the database and install required Odoo apps (one-time)

```bash
docker exec odoo20-app odoo -d odoo_qa \
  -i sale_management,purchase,crm,stock_account,contacts \
  --without-demo=all --stop-after-init

# A CLI-initialized database's "admin" login password is not the same as
# admin_passwd (the master/database-management password in odoo.conf) --
# the seed scripts authenticate as the login user "admin" over XML-RPC,
# so set it explicitly to match test-data/.env's ODOO_PASSWORD:
docker exec -i odoo20-app odoo shell -d odoo_qa --no-http <<'PYEOF'
user = env['res.users'].search([('login', '=', 'admin')], limit=1)
user.write({'password': 'admin_dev_pw'})
env.cr.commit()
PYEOF
```

> `scripts/ci/bootstrap-odoo.sh` runs this exact sequence (plus seeding)
> end-to-end — use it directly instead of these two steps if you'd
> rather not copy-paste.

### 3. Seed Test Data

```bash
cd test-data
pip install -r requirements.txt
cp .env.example .env   # adjust if your local Odoo differs from the defaults
python seed_all.py
```

Re-running `seed_all.py` is safe — it's idempotent and upserts by business
key (login, email, default_code, etc.) instead of creating duplicates.

### 4. Run Selenium Java suite

Requires Java 17+ and Maven 3.9+ on PATH.

```bash
cd selenium-java
cp .env.example .env   # adjust BROWSER/HEADLESS as needed
mvn clean test
mvn io.qameta.allure:allure-maven:report   # HTML report in target/site/allure-maven-plugin-report
```

### 5. Run Playwright TypeScript suite

Requires Node 20+.

```bash
cd playwright-typescript
cp .env.example .env
npm install
npx playwright install chromium firefox webkit
npx playwright test tests/smoke
npx playwright test tests/leadtocash --project=chromium
npm run report         # HTML report
npm run allure:generate && npm run allure:open   # Allure report
```

### 6. Run API-level tests (JSON-RPC, no browser)

```bash
cd api-tests
cp .env.example .env
npm install
npx playwright test
```

### 7. Run standalone database consistency checks

```bash
cd database-validation
pip install -r requirements.txt
cp .env.example .env
python validate_lead_to_cash.py      # validates the most recently confirmed order
```

> Postgres is published on host port **5433** (not 5432) — a native
> Postgres install commonly already owns 5432 on Windows dev machines.

### 8. Run the AI agentic suite (Claude-backed)

```bash
cd ai-agentic-testing
cp .env.example .env   # fill in ANTHROPIC_API_KEY
npm install
npx playwright install chromium
npm test
```

## CI/CD

Every suite runs in GitHub Actions against a freshly seeded Odoo instance
started from `docker/docker-compose.yml` — no suite ever runs against
whatever state a previous CI run left behind.

| Workflow | Trigger | What it runs |
|---|---|---|
| `playwright-tests.yml` | push/PR to `main`, manual | Playwright suite (chromium) |
| `selenium-tests.yml` | push/PR to `main`, manual | Selenium Java suite (all 7 TestNG test groups) |
| `api-tests.yml` | push/PR to `main`, manual | JSON-RPC API suite |
| `ai-agentic-tests.yml` | weekly schedule, manual | Claude-backed agentic suite (skipped if `ANTHROPIC_API_KEY` isn't configured as a repo secret) |

All four share one bootstrap script, [`scripts/ci/bootstrap-odoo.sh`](scripts/ci/bootstrap-odoo.sh):
start the containers, initialize the database with the required modules,
reset the `admin` user's password to match what the seed scripts expect
(a CLI-initialized database's login password isn't the master password
in `odoo.conf`), then run `test-data/seed_all.py`. Each workflow run gets
its own disposable database — it's the exact same bootstrap this README's
local setup walks through, just scripted end-to-end.

## Status

All six business workflows are implemented and verified across all four
testing layers (Selenium, Playwright, API, DB validation), the AI
agentic testing module is built, CI/CD is wired up end-to-end, and
interview preparation docs are complete — see
[`docs/interview-preparation/`](docs/interview-preparation/README.md)
for full architecture notes and 100+ Q&A across 13 documents.

## Test Credentials (local only — never use in production)

| Field | Value |
|---|---|
| Database | `odoo_qa` |
| Admin login | `admin` |
| Admin password | `admin_dev_pw` |
