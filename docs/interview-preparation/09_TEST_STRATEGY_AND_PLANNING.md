# Test Strategy & Planning — Interview Prep

## Q&A

**Q: How did you decide what to automate at each layer, rather than
automating everything everywhere?**
A: Each layer answers a different question, so each workflow's coverage
is shaped by what that layer is actually good at proving. UI (Selenium +
Playwright) proves a real user can complete the flow through the
rendered app. API proves the business logic holds independent of any
UI bug, and runs far faster. DB validation proves the data is actually
correct, not just that the UI displayed something plausible. Nothing
here duplicates effort for its own sake — each layer tests the same
business outcome from a genuinely different angle.

**Q: What's your test data strategy, and why idempotent seed scripts
instead of fixtures loaded per test?**
A: `test-data/seed_config.py` is the single source of truth for fixed
companies, users, products, and settings, applied via idempotent
XML-RPC upserts (`ensure_one` — find by business key, write if found,
create if not). Re-running the seed is always safe, which matters
because CI reseeds a fresh database on every run and local development
reseeds repeatedly during debugging — neither should accumulate
duplicates or require a manual cleanup step first.

**Q: Why a dedicated "QA Business Admin" persona rather than using
Odoo's default `admin` user for the main workflow tests?**
A: `admin` defaults into whatever company/chart-of-accounts state the
instance happens to be in, creating cross-company crossover risk for
tests that need predictable company scoping. A dedicated persona,
scoped to one company from creation with just enough rights to drive a
full happy-path flow, avoids that entirely — and role-restricted
personas (Purchase/User-only, Sales/User-only, etc.) are kept separate
specifically for permission-boundary scenarios like Approval Workflow
and Multi-Company, where the *limitation* of the persona is the point
of the test.

**Q: How do you decide when a flaky test is a real bug vs. acceptable
noise?**
A: By checking the actual database state at the point of failure, every
time, before assuming it's "just flaky." Several failures that looked
like generic SPA timing issues turned out to be real bugs (a double-
record-creation race, a silently-dropped keystroke, a multi-quant-row
arithmetic error) once the underlying data was inspected directly.
Only after confirming the backend state was genuinely correct and the
failure was purely a UI re-render visibility lag was it treated as
acceptable, bounded flakiness (and even then, mitigated with a
reload-and-recheck fallback, not just a blind retry).

**Q: What's your approach to assertions — UI state, or something
stronger?**
A: Database state, wherever a business outcome is being verified. UI
assertions in this repo are mostly used as *progress checks within* a
test (confirming a button is now visible before trying to click it),
not as the final proof the workflow succeeded. The actual pass/fail
signal for "did the business transaction happen correctly" comes from
a SQL query, consistent across all four layers.

**Q: How would you prioritize test coverage if you had to cut scope by
half?**
A: Keep DB validation and API tests for every workflow (cheapest to run,
highest signal on correctness) and the Playwright UI suite for the
primary happy path of each. I'd cut the Selenium duplication first
(keeping it for 2-3 representative workflows to still demonstrate the
skill) before cutting any workflow's DB-layer coverage, since UI
redundancy across two frameworks is the lowest-value coverage per hour
spent relative to the other layers.

**Q: What's your definition of "done" for a workflow in this project?**
A: All four layers implemented, each independently verified stable
across at least three consecutive runs (not just one green run, which
can hide a 1-in-3 flake), any bug found along the way root-caused and
fixed rather than retried around, and the DB validator logic consistent
across its three language ports.

**Q: How do you avoid test interdependence (one test's leftover data
breaking another)?**
A: Mostly by generating unique identifiers per run (timestamp-suffixed
product codes, e.g. `QA-INV-${Date.now()}`) so parallel or repeated runs
don't collide on business-key upserts, and by querying for "the most
recent matching record created after this test started" rather than
assuming a fixed id. The one case where this wasn't enough — shared
seeded products accumulating historical stock/order noise over many
local runs — was the actual root cause behind the CI decision to always
start from a fresh database rather than a persisted one.
