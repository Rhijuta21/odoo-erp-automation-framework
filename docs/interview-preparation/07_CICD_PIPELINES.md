# CI/CD Pipelines — Interview Prep

## Q&A

**Q: Why four separate workflows instead of one big pipeline?**
A: Each layer has a different trigger profile and failure cost. The
Playwright/Selenium/API suites run on every push/PR to `main` plus
manual dispatch — they're fast enough and valuable enough to gate every
change. The AI agentic suite calls the real Claude API on every step of
every test (real cost and latency, and inherently less deterministic),
so it runs on a weekly schedule instead of blocking every PR, and skips
cleanly if `ANTHROPIC_API_KEY` isn't configured as a repo secret rather
than failing the run every week.

**Q: Why does every workflow start its own fresh Docker stack instead
of testing against a shared, long-lived environment?**
A: A persisted environment accumulates state between runs — exactly the
problem this project hit directly: enough historical test data piled up
in a shared dev database that Odoo's client-side re-rendering visibly
slowed down, causing previously-passing tests to start timing out for
reasons that had nothing to do with the code under test. Each CI run
getting its own disposable `docker compose` stack means every run starts
from the same known-good, empty state — no flakiness inherited from a
previous run's leftovers.

**Q: Walk through what `scripts/ci/bootstrap-odoo.sh` actually does and
why each step exists.**
A: (1) `docker compose up -d` starts Postgres + Odoo. (2) Poll
`/web/login` until it returns 200 — a fresh container takes a few
seconds to accept connections. (3) `odoo -i sale_management,purchase,
crm,stock_account,contacts --without-demo=all --stop-after-init`
creates the database and installs exactly the modules the seed scripts
and test suites touch (pulling in their own dependencies automatically).
(4) Reset the `admin` user's login password via `odoo shell` — a real
gap this surfaced: a CLI-initialized database's `admin` login password
is *not* the same as `admin_passwd` (the master/database-management
password in `odoo.conf`), so the seed scripts' XML-RPC login as `admin`
fails with "Authentication failed" until this step runs. (5) Run
`test-data/seed_all.py` to populate companies, users, products, and
settings.

**Q: That admin-password issue sounds like something you found the hard
way. How did you debug it?**
A: After dropping and recreating the database (with the user's
explicit approval, since it's destructive), the very first seed attempt
failed with a plain "Authentication failed for admin" — not a timeout,
not a flaky UI issue, an actual auth rejection. Checking `res_users` in
Postgres directly confirmed the `admin` login row existed, which ruled
out "the user wasn't created." That narrowed it to "the password is
wrong," which made sense once I remembered the master password
(`admin_passwd`) and a login user's password are two different things
in Odoo — confirmed by resetting it explicitly via `odoo shell` and
re-testing successfully.

**Q: Why `browser-actions/setup-chrome` in the Selenium workflow but not
the Playwright one?**
A: Playwright ships and manages its own browser binaries
(`npx playwright install`), version-pinned to the `@playwright/test`
release in use. Selenium (via WebDriverManager) expects a system-
installed Chrome and downloads a matching `chromedriver` — GitHub's
hosted runners usually include Chrome, but pinning it explicitly removes
a dependency on "whatever happens to be preinstalled this month."

**Q: How are artifacts (reports, traces) preserved for a failed CI
run?**
A: Each workflow uploads its HTML/Allure report unconditionally
(`if: always()`) and its traces/screenshots/Surefire reports only on
failure (`if: failure()`), plus a tail of the Odoo container logs on
failure — so a red run's root cause is diagnosable from the uploaded
artifacts without needing to reproduce it locally first.

**Q: What would you add if this moved from a portfolio project to a
real production pipeline?**
A: Test sharding/parallelization across multiple runners (the Selenium
suite currently runs all TestNG groups sequentially in one job), a
required-status-check branch protection rule tying these workflows to
merge eligibility, and a scheduled nightly full-matrix run (all three
Playwright browser projects, not just chromium) separate from the
faster chromium-only PR gate.

**Q: Why cap the Selenium/Playwright CI timeouts the way you did?**
A: Generous enough to absorb real but legitimate slowness (cold
container starts, multi-step workflows like Approval Workflow's two
independent login sessions), but bounded so a genuinely hung job fails
the build rather than burning CI minutes indefinitely — 45 minutes for
the UI suites, 30 for the faster API suite.
