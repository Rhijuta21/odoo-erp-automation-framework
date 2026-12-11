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

### 2. Install required Odoo apps (one-time, after creating the database)

```bash
docker exec odoo20-app odoo module install -d odoo_qa crm sale_management purchase stock account
```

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

## Status

Work in progress — see `docs/interview-preparation/PROJECT_OVERVIEW.md` for
full architecture and milestone tracking.

## Test Credentials (local only — never use in production)

| Field | Value |
|---|---|
| Database | `odoo_qa` |
| Admin login | `admin` |
| Admin password | `admin_dev_pw` |
