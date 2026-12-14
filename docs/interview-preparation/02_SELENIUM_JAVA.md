# Selenium + Java — Interview Prep

## Q&A

**Q: Why ThreadLocal for the WebDriver instance?**
A: `DriverFactory` keeps one driver per thread so parallel TestNG methods
never share a browser session — a shared driver across threads would
either throw (most drivers aren't thread-safe) or silently corrupt state
(two tests clicking in the same browser). For the Multi-Company and
Approval Workflow tests, which deliberately need *two* concurrent
sessions on one thread (two logged-in personas at once, to prove
data isolation), a second method —
`DriverFactory.createIndependentDriver()` — hands back a driver
completely outside the ThreadLocal, owned and quit by the test itself.

**Q: How does this framework handle Odoo's SPA rendering quirks (stale
DOM nodes)?**
A: `BasePage.waitVisible()`/`waitClickable()` don't use
`ExpectedConditions.visibilityOfElementLocated`, which only inspects the
*first* DOM match. Owl (Odoo's frontend framework) can leave a stale,
hidden duplicate node mid-transition while a second, genuinely visible
match exists elsewhere in the DOM — so these helpers loop over *every*
match returned by `findElements()` and return the first one that's
actually displayed. This single fix underlies almost every reliable wait
in the framework.

**Q: Describe a real race condition you found and how you fixed it.**
A: Clicking an Inventory kanban card's action button and then a separate
"New" button occasionally created two separate draft `stock.picking`
records for one logical click — confirmed by querying Postgres directly
and finding two near-identical draft rows created milliseconds apart.
A settle-delay band-aid reduced the frequency but didn't eliminate it.
The real fix was removing the race entirely: create the record via a
single atomic authenticated `fetch()` call to `/web/dataset/call_kw`
(the same JSON-RPC endpoint the UI itself calls) instead of two
sequential UI clicks, then navigate directly to the new record's form.

**Q: Why `executeAsyncScript` / authenticated in-page `fetch()` calls at
all, in a Selenium suite?**
A: Several Odoo actions have no stable, version-independent UI button
(e.g., creating a vendor bill from a received PO — the "Create Bill"
button doesn't exist in this build; the real action is the public
method `purchase.order.action_create_invoice`). Rather than hunt a
fragile locator for a button that might not exist, the test calls the
same backend method the button *would* call, via a `fetch()` that
reuses the browser's existing authenticated session — no extra auth
plumbing needed. It's invoked from Selenium via
`((JavascriptExecutor) driver).executeAsyncScript(...)`.

**Q: What was the "Mark as To Do" bug, concretely?**
A: A `stock.picking` created directly (not via a confirmed sale/purchase
order) starts in Draft, where the "Validate" button is visible but
inert — clicking it does nothing until "Mark as To Do" transitions the
record to Ready first. Missing this step caused repeated `click
Validate -> nothing happens -> test proceeds as if stock had moved`
bugs, which only surfaced downstream as wrong quantity assertions,
making the root cause non-obvious from the failure alone.

**Q: How do you handle a field that recomputes on every keystroke?**
A: `sendKeys()`/`pressSequentially()`-style real keystroke simulation can
race a field's own re-render — typing "10" into a quantity field whose
line total recomputes after each character landed as just "1" in one
real bug here (confirmed by checking the resulting order's actual total
in Postgres). The fix was `BasePage.setValueAtomically()`: set the
`<input>`'s value via its native property setter and dispatch real
`input`/`change` events directly, mirroring Playwright's `.fill()`
semantics, rather than simulating individual keystrokes.

**Q: Why does `PurchaseOrderPage.waitForState()` reload the page if the
first wait fails?**
A: The server-side state transition can complete while the client's
status-bar stepper stays visually stuck on the old step (an Owl
re-render timing gap, not a backend bug — confirmed via direct DB query
showing the correct new state while the UI still showed the old one). A
single reload forces a fresh render from the already-correct server
state rather than waiting out a client that was never going to repaint
on its own — the same pattern `InvoicePage.post()` uses for posting.

**Q: How is Allure reporting wired in, and why use `@Step` annotations?**
A: Each test method is broken into `@Step`-annotated private methods
(e.g. "Create quotation, add product, confirm order"), so the Allure
report shows a readable narrative of what happened, not just a pass/fail
on one giant test method — useful both for debugging a failure and for
a non-technical stakeholder reading the report.

**Q: What's the biggest limitation of this Selenium suite as written?**
A: It drives one browser engine (Chrome, via WebDriverManager) rather
than a grid; cross-browser coverage for the classic-tool side of this
project leans on Playwright's multi-engine project config instead. For
a production suite I'd add Firefox/Edge coverage to the Selenium side
too, or accept Playwright as the cross-browser layer and keep Selenium
scoped to proving Selenium competency specifically.
