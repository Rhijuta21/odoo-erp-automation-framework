# Database Validation — Interview Prep

## Q&A

**Q: Why query Postgres directly instead of trusting UI/API assertions
alone?**
A: A UI test can pass by clicking every right button while the backend
computed the wrong number — the screen *looked* right. A DB check is
the actual source of truth: it confirms the record that exists after
the test is the record that should exist, independent of whatever the
UI chose to display. Every workflow in this repo pairs UI/API actions
with a direct SQL assertion for exactly this reason.

**Q: Describe the multi-quant-row bug and why it was hard to catch.**
A: Odoo can legitimately hold more than one `stock_quant` row for the
same product+location (e.g., a freshly inserted row whose `quantity`
hasn't finished recomputing, or genuinely split rows by lot/package).
A validator that does `ORDER BY id DESC LIMIT 1` — "just get the latest
one" — silently picks the wrong row whenever a second one exists,
producing an on-hand quantity that's correct-looking but wrong. The fix
sums across all matching rows (`SUM(quantity) GROUP BY location`) since
on-hand is genuinely their total, not whichever row was inserted last.
This was only caught by manually reconciling expected vs. actual
quantities against the raw table, not by any single failing assertion
message alone.

**Q: Why exact-match on `complete_name` instead of `LIKE`?**
A: A `LIKE '%WH1/Stock%'` substring match also matches that location's
own children — "WH1/Stock/QA Shelf A" contains "WH1/Stock" as a
substring — silently grabbing the wrong quant row depending on result
ordering. Exact equality on the fully-qualified `complete_name` is the
only match that can't accidentally widen to a child location.

**Q: How do you decide what to validate for a given workflow?**
A: Trace the actual tables Odoo touches for that business transaction,
not just the top-level record's state. For Return-to-Refund, that's not
just `sale_order.state` but also `stock_picking.state` for both the
original delivery *and* the return receipt (looked up by
`origin = 'Return of <delivery name>'`, not by the sale order name,
since that's how Odoo actually links a return to its source), plus
`account_move.payment_state = 'reversed'` on the original invoice and
`move_type = 'out_refund'` with `reversed_entry_id` pointing back at it
on the credit note.

**Q: Why maintain the same validator logic in three languages (Python,
TypeScript, Java) instead of one shared library?**
A: Each test suite needs to assert without a cross-process dependency
on the others being installed — a Selenium Java test shouldn't require
Node to be present. The Python versions in `database-validation/` are
the canonical standalone reference (also runnable on their own via
`validate_*.py` CLI scripts for manual spot-checks); the TS/Java copies
are deliberate, documented ports kept in sync by convention. The
trade-off is explicit: three places to update one query change, in
exchange for each suite staying fully self-contained.

**Q: What's a real example of a query bug that produced a believable-
but-wrong result?**
A: Early in Inventory Management, a validator computed an expected
on-hand quantity of 60 but Postgres showed 80. Tracing the actual
`stock_move` rows revealed the real cause wasn't a query bug at all —
a UI race had created two draft receipt pickings instead of one,
meaning the "100 received" assumption the whole downstream math depended
on was never true. The validator was correctly reporting a real
discrepancy; the actual defect was upstream in the UI automation. This
is the general value of a DB check: it won't let a UI-layer bug produce
a false "everything's fine."

**Q: What tolerance do you use for numeric comparisons, and why?**
A: A small epsilon (e.g. 0.01) rather than exact equality, since
quantities and monetary amounts pass through floating-point
computation in both Odoo and the test's own arithmetic — exact equality
risks false failures from harmless rounding, while too loose a
tolerance risks hiding a real off-by-a-noticeable-amount bug. The
tolerance is sized to the domain (currency/stock units), not a single
global constant.

**Q: How do you keep DB validators from becoming a second source of
business-logic drift as Odoo's schema evolves?**
A: Each validator documents, in a code comment, *why* it queries what it
queries (e.g., the valuation check explaining that this Odoo build's
automated real-time valuation journal entries never fire, so
`stock_move.value` is checked instead of `account_move_line` — a
deliberate pivot after confirming the mechanism was broken
environment-wide, not a test bug). That context is what lets a future
maintainer tell "the schema changed, update the query" apart from
"this was always a workaround for a specific known gap."
