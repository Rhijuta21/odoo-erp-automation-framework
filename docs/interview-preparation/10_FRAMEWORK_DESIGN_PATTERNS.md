# Framework Design Patterns — Interview Prep

## Q&A

**Q: Why Page Object Model, and how strictly is it applied here?**
A: Every page (LoginPage, QuotationPage, PurchaseOrderPage,
InvoicePage, etc.) owns its own locators and the actions you can take on
it; tests read as a sequence of business actions
(`quotationPage.confirmOrder()`), not raw selectors. It's applied
consistently across both Selenium and Playwright with near-identical
page object shapes in each language, which is also what made it
possible to port a fix found in one framework (e.g., the "Mark as To
Do" step) directly across to the other without redesigning anything.

**Q: What's `BasePage`, and what does it centralize?**
A: The common plumbing every page object needs: navigation (`open()`),
waiting for an element across all DOM matches rather than just the
first (working around Owl's stale-node quirk), clicking via JS where a
real click would be intercepted by an overlay, resolving a record by
business name via an authenticated `fetch()` instead of relying on
breadcrumb navigation, and (in the Selenium version)
`setValueAtomically()` for fields that race real keystroke simulation.
Centralizing these meant a fix discovered on one page object (e.g., the
stale-node iteration fix) could be applied once and benefit every page
that used the same helper.

**Q: Why do some actions use direct authenticated `fetch()`/JSON-RPC
calls instead of clicking a button?**
A: When no stable, version-independent UI button exists for an action —
confirmed via direct RPC exploration that the button *would* just call
a specific backend method — calling that method directly via a fetch
reusing the existing browser session is more robust than hunting a
locator for a button that might not exist in this exact build. It's
used sparingly and only where justified (vendor bill creation, return
picking creation, inventory count adjustment), always with a comment
documenting how the real action was confirmed.

**Q: How do the Playwright and Selenium DB validators stay in sync,
architecturally?**
A: They're not imported from one shared module — each language has its
own copy, deliberately, so each suite stays self-contained. What's
shared is the *query logic and the comments explaining why* (e.g., the
multi-quant-row sum fix, or the exact-match-vs-LIKE location lookup),
kept consistent by convention across the Python canonical version,
the TypeScript port, and the Java port. A fix found via one language's
test failure was propagated to all three in every case in this
project.

**Q: What's the fixture structure in the Playwright suite?**
A: `fixtures/pageFixtures.ts` extends Playwright's base `test` with one
fixture per page object (`loginPage`, `quotationPage`, `deliveryPage`,
etc.), so a spec file destructures exactly the pages it needs from the
test callback's parameters rather than manually instantiating each one.
Adding a new page object means adding one fixture entry, not touching
every existing spec.

**Q: Why does `TransferPage.createNew()` return a record id from a
JSON-RPC call instead of clicking a "New" button, specifically?**
A: This was a direct fix for a found race: clicking a kanban card's
action button and then a separate "New" button occasionally created two
separate draft `stock.picking` records for one logical click (confirmed
via direct DB inspection — two near-identical draft rows, milliseconds
apart). Creating the record via one atomic authenticated fetch call
removes the two-click race entirely, then the test navigates directly
to the new record's form via the explicit-model URL route
(`/odoo/stock.picking/<id>` — the generic `/odoo/<app>/<id>` route
resolves to the app's *default* model, not necessarily the one you
want).

**Q: How do you handle multi-session tests (two logged-in personas at
once) architecturally?**
A: Selenium: `DriverFactory.createIndependentDriver()` returns a second
driver completely outside the normal per-thread ThreadLocal, owned and
quit directly by the test. Playwright: `browser.newContext()` creates a
second isolated cookie jar/session from the same browser instance. Both
patterns exist specifically because the Multi-Company and Approval
Workflow tests need genuinely separate sessions to prove isolation, not
just two sequential logins reusing the same session state.

**Q: What would you refactor first if this codebase kept growing?**
A: Extract the repeated "settle after a state-changing click, reload if
a client-stuck-rendering symptom is detected" pattern (used in
`InvoicePage.post()`, `PurchaseOrderPage.waitForState()`, and similar
spots) into one shared helper with a name that documents the pattern
itself, rather than each page object re-discovering and reimplementing
the same reload-fallback logic locally.
