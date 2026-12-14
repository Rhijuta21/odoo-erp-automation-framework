# Project Overview — Interview Prep

## What is this project?

An enterprise-style QA automation portfolio built against **Odoo 20.0
Community Edition**, covering six real business workflows end-to-end
across four independent testing layers: Selenium (Java), Playwright
(TypeScript), API/JSON-RPC, and direct database validation, plus a
Claude-backed AI agentic testing module and a full CI/CD pipeline.

## Q&A

**Q: Why target Odoo specifically, rather than a toy demo app?**
A: Odoo is a real, complex, multi-module ERP (CRM, Sales, Purchase,
Inventory, Accounting) running as an actual single-page application with
all the quirks of production software — stale DOM nodes, async
reconciliation, multi-step state machines (RFQ → confirmed → done),
company-scoped data. Demo apps don't surface the kinds of bugs this
project found; a real ERP does.

**Q: Why six business workflows, and why those six?**
A: Lead-to-Cash and Procure-to-Pay are the two canonical "money in /
money out" flows every ERP has. Inventory Management, Return-to-Refund,
Multi-Company, and Approval Workflow each stress a different dimension
— stock/valuation correctness, reversal/compensating transactions,
data isolation across tenants, and role-based business process gating.
Together they cover sales, purchasing, stock, accounting, security, and
process-control without needing a seventh workflow to prove the point.

**Q: Why four testing layers instead of just one UI framework?**
A: Each layer answers a different question and catches different bugs.
UI tests (Selenium/Playwright) prove a real user can complete the flow
through the actual rendered app. API tests prove the same business logic
holds when driven directly via JSON-RPC, independent of any UI bug.
Database validation proves the *data* ended up correct — a UI test can
pass by clicking all the right buttons while the backend silently
computed the wrong total; only a DB check catches that. Having two UI
frameworks (Selenium and Playwright) was a deliberate choice to
demonstrate competence in both the dominant classic tool and the modern
one, and because a few flaky-UI bugs only reproduced in one of the two
engines (see the debugging doc).

**Q: What's the architecture at a glance?**
A: A disposable Docker stack (Odoo 20 + Postgres 16) is seeded via
idempotent XML-RPC scripts (`test-data/`) defining fixed companies,
users, products, and settings. Each of the four test layers lives in its
own directory with its own dependency manifest, all pointed at the same
seeded instance. `database-validation/` holds the DB assertion logic,
shared conceptually (not literally — see below) across all four layers.
GitHub Actions spins up a fresh instance per workflow run rather than
depending on persisted state.

**Q: The DB validators exist in three different languages/layers —
isn't that duplicated logic?**
A: Yes, deliberately. `database-validation/validators/*.py` is the
canonical standalone reference; `playwright-typescript/config/*DbValidator.ts`
and `selenium-java/.../*DbValidator.java` are same-logic ports used
inline by their respective suites so each framework can assert without
cross-language process calls. The trade-off (three places to update a
query) was accepted in exchange for each suite being self-contained and
runnable without the others installed. In a production codebase at
scale this would more likely be a single shared validation service the
suites call over HTTP — a reasonable extension this project doesn't need
at its current size.

**Q: What would you do differently if you rebuilt this today?**
A: I'd introduce the RPC-based record-creation pattern (see the
Inventory Management fixes — creating a stock.picking via an
authenticated fetch instead of clicking through "New") from day one for
every record-creation step, not just the ones that turned out flaky.
It's more robust than UI clicking *and* faster, and I only adopted it
reactively after finding the double-record race. I'd also bake the
"Mark as To Do" / draft-state quirks into a single shared helper instead
of discovering and fixing them per-page-object.

**Q: What's the one thing you'd want a reviewer to notice first about
this project?**
A: That the UI automation and the correctness checks are deliberately
decoupled — every workflow's real assertion is a database query, not a
UI assertion. That design choice is what let this project reliably
distinguish real bugs from UI flakiness throughout, rather than
chasing ambiguous "sometimes it fails" reports.

**Q: How would you demo this project in 5 minutes?**
A: Run one workflow (Lead-to-Cash) across all four layers live: Selenium
driving a real browser, then the same flow in Playwright, then the
identical business outcome asserted via raw JSON-RPC, then the exact
SQL query proving the invoice was posted and paid. That shows the same
business guarantee verified four independent ways in under five minutes
— the structure of the whole repo, just scoped down.
