# API Testing (JSON-RPC) — Interview Prep

## Q&A

**Q: Why test at the API layer at all if UI tests already cover the
workflow?**
A: The API suite proves the *business logic* holds independent of any
UI bug — if a Playwright test fails, you don't know yet whether the
backend is wrong or just the button you clicked. The API suite also
runs in seconds rather than tens of seconds per test (no browser, no
rendering), making it the cheapest layer to run on every push.

**Q: What does `OdooJsonRpcClient` actually wrap?**
A: A thin class around Playwright's `APIRequestContext`, posting to
Odoo's `/web/session/authenticate` and `/web/dataset/call_kw` endpoints
with the standard JSON-RPC 2.0 envelope. `create()`, `write()`,
`searchRead()`, and `callButton()` are convenience wrappers over the
single `call()` method — no ORM, just raw HTTP, which is the point: it
proves the API surface itself works, not a client library's
abstraction over it.

**Q: How do you call a method with no stable UI entry point via the
API?**
A: The same way the Selenium/Playwright suites do when a button doesn't
exist — call the real backend method directly. For
Procure-to-Pay, `purchase.order.action_create_invoice` is invoked
directly rather than hunting a "Create Bill" button that isn't in this
build; for Return-to-Refund, the classic `stock.return.picking` wizard
model doesn't exist in this Odoo 20 build at all (confirmed via a 404
from a direct `fields_get` call, not a 403 — a true `KeyError` in
Odoo's model registry), so the return picking is built directly by
mirroring exactly what that wizard does under the hood: swap the
delivery's locations, point it at the warehouse's incoming picking
type, link it back via `origin`.

**Q: Describe a real "the UI hides this, but the API doesn't" finding.**
A: The Approval Workflow's `button_approve` method does **not** raise an
`AccessError` for a user without Purchase/Administrator rights — it
silently no-ops. The UI hides the Approve button from unauthorized
users, which looks like a hard security boundary, but calling the
method directly via RPC succeeds (no exception) while the order's state
simply never moves. The correct test assertion is therefore "the state
doesn't change," not "the call throws" — a meaningfully different (and
more accurate) security claim than what the UI alone would suggest.

**Q: How do you test multi-company data isolation at the API layer?**
A: Two independent `APIRequestContext`s (separate cookie jars — reusing
one shared context to authenticate twice would just overwrite the first
session's cookie) each log in as a different persona scoped to a
different company, each create and confirm their own order, then
cross-check: a `search_read` for the *other* company's order id must
come back an empty list. That's a materially stronger claim than
checking `company_id` is merely set correctly — it proves Odoo's
record rule actually filters query results, not just that direct access
by ID is blocked.

**Q: Why does the reversal/credit-note test call `default_get` /
explicitly pass `journal_id`?**
A: Creating `account.move.reversal` via bare RPC `create()` doesn't run
the wizard's UI-side defaulting logic (`journal_id` is populated via an
onchange, not a true field default) — a bare `create()` call fails with
a NOT NULL constraint violation. The fix fetches the invoice's own
journal explicitly and passes it through, mirroring what the wizard's
form would show pre-selected.

**Q: What's the risk of over-relying on internal/private methods via
direct RPC calls?**
A: They're not part of Odoo's guaranteed public contract — a method
name or its signature can change between versions without the same
deprecation care a documented API gets. Each usage in this project is
commented with how it was discovered (direct RPC exploration against
the real server, confirming it's the exact action a UI button would
call) specifically so a future reader knows it's a deliberate, verified
choice rather than a guess.

**Q: How do these tests avoid becoming flaky, given no browser
rendering to wait on?**
A: Mostly by not needing timing waits at all — HTTP calls are
synchronous and the response confirms completion server-side. Where a
multi-step chain depends on a side effect (e.g., a wizard's
`reverse_moves()` triggering invoice reversal), the test reads the
actual returned action/result object rather than assuming a fixed
delay elapsed, which is both faster and more reliable than a UI
equivalent would be.
