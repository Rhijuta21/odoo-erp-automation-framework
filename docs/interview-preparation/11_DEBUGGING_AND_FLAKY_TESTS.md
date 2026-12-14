# Debugging & Flaky Tests — Interview Prep

This doc is deliberately the most "war stories" heavy of the set — every
example here is a real bug found and fixed in this project, not a
hypothetical.

## Q&A

**Q: What's your general process when a test fails intermittently?**
A: Check the actual database state at the moment of failure before
assuming it's "just flaky." In this project, that single habit
distinguished real bugs from acceptable noise every time: a UI
assertion failing can mean the UI is slow, *or* it can mean the backend
genuinely did the wrong thing and the UI is faithfully reporting it.
Only a direct SQL query tells you which.

**Q: Give a concrete example where the DB check revealed the UI wasn't
actually the problem.**
A: An Inventory Management test expected an on-hand quantity of 60 but
got 80. Tracing the actual `stock_move` rows showed two draft receipt
pickings had been created for one logical "New" click — the "100
units received" the test's math assumed had never actually completed,
because the receipt was stuck in Draft, not because the downstream
arithmetic was wrong. The real defect was an upstream UI race creating
duplicate records, not a quantity-calculation bug.

**Q: Describe the double-record-creation race and how you confirmed the
root cause.**
A: Clicking an operation-type kanban card's action button, then a
separate "New" button, occasionally created two near-identical draft
`stock.picking` rows milliseconds apart — confirmed by querying
Postgres directly and seeing both rows' `create_date` values a tenth of
a second apart, ruling out "two separate test runs" and confirming it
was one click somehow firing twice. A settle-delay reduced the
frequency but didn't eliminate it; the actual fix replaced the two-click
UI flow with a single atomic RPC call to create the record.

**Q: Describe a bug where the fix made things *worse* at first, and how
you caught that.**
A: After fixing the double-record race, a separate full-suite run
started failing with the receipt stuck in Draft state entirely. Tracing
again: Selenium's `DeliveryPage.validate()` was missing a "Mark as To
Do" click that the Playwright version already had — a record created
directly via RPC (more "raw" than one born from a confirmed order)
needed that step even more reliably than before. Comparing the two
language implementations side-by-side (not just re-reading the failing
one) is what surfaced the gap.

**Q: What's an example of a bug that only reproduced after resetting
test data, not before?**
A: A Selenium Approval Workflow test consistently failed waiting for a
"Purchase Order" state label that never appeared. Checking Postgres
showed the order *was* in `state='purchase'` — correct. The actual bug:
the order total was $172.50 (1 × $150 × 1.15) instead of the expected
$1,725.00 (10 × $150 × 1.15), meaning a quantity field's "10" had been
typed as just "1" — a `sendKeys()` race against the field's own
on-keystroke recompute, silently dropping the trailing digit. The order
correctly never crossed the $500 approval threshold with only 1 unit,
so it legitimately skipped the "To Approve" state the test was waiting
for — a quantity-input bug masquerading as a wait-timing bug.

**Q: How do you distinguish "genuine environment slowness" from "a real
race condition" when a test times out?**
A: Re-run it several times and check whether the *symptom* is identical
each time. Genuine slowness tends to produce the same kind of timeout
in the same place, just occasionally. A real race tends to produce
*different* symptoms across different runs (one run: a dropdown never
opens; another run: a different field ends up stuck; another: a
downstream quantity is simply wrong) — because the underlying bug
manifests differently depending on exactly when the race lands. Several
"probably just flaky" assumptions in this project were overturned by
noticing the failure mode kept changing shape.

**Q: Describe the stale-DOM-node pattern and how the framework handles
it generally.**
A: Odoo's Owl framework can leave a hidden, duplicate DOM node behind
mid-transition while a second, genuinely visible match exists
elsewhere. A wait helper that only inspects the *first* DOM match
(Selenium's default `ExpectedConditions.visibilityOfElementLocated`,
for instance) can poll forever against the stale node. The fix, applied
project-wide once discovered, is to loop over *every* match for a
locator and return the first one that's actually displayed/enabled —
never assume the first match in document order is the live one.

**Q: What's your approach to adding a fixed delay (`sleep`/
`waitForTimeout`) as a fix — is that ever acceptable?**
A: Only as a last resort, and only after confirming via direct DB
inspection that the underlying operation genuinely needs wall-clock
time to settle server-side (e.g., a `5000`ms wait after a final
delivery validate, because querying the DB immediately after can
observe a transient pre-commit state). A fixed delay that's actually
working around a logic bug (like the double-record race) just makes
the bug rarer, not fixed — which is exactly what happened here before
the real RPC-based fix replaced it.

**Q: How do you keep a reload-and-recheck fallback from masking a real
bug?**
A: Only reach for it after confirming, via direct DB query, that the
server-side state is *already correct* when the client appears stuck —
i.e., it's provably a rendering lag, not a failed action. `InvoicePage
.post()` and `PurchaseOrderPage.waitForState()` both use this pattern
specifically because that check was done first; neither was added
speculatively to "see if it helps."
