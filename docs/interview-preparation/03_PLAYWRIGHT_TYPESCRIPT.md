# Playwright + TypeScript — Interview Prep

## Q&A

**Q: Why maintain both a Playwright and a Selenium suite instead of
picking one?**
A: Partly to demonstrate range across both the modern auto-waiting tool
and the classic industry-standard one, and partly because they found
*different* bugs — a few timing issues (the destination-location
autocomplete dropdown not reopening after `.fill()` on a freshly-created
record) only reproduced in Playwright/Chromium's rendering timing, while
others (the stale-stepper-node issue) only reproduced in Selenium. Two
engines is a cheap way to widen the net.

**Q: How does `.fill()` differ from typing, and why does it matter
here?**
A: `.fill()` sets the input's value atomically (one DOM mutation,
one `input` event) rather than simulating individual keystrokes. For a
destination-location field pre-populated with a default value
("WH1/Stock"), typing character-by-character via `pressSequentially()`
triggered the autocomplete's own auto-select mid-keystroke once a
unique prefix matched, jumping focus away before the full string was
typed and leaking partial text ("helf A") into an unrelated adjacent
row. `.fill()` sidesteps the race entirely.

**Q: Describe a bug where `.fill()` wasn't the full fix.**
A: On a freshly RPC-created picking record, `.fill()` into the
destination-location field occasionally didn't open the autocomplete
dropdown at all (confirmed via the trace viewer: the fill resolved, but
no matching `.o-autocomplete--dropdown-item` ever appeared, hanging the
test for 60s). The fix layers a bounded wait for the dropdown after
filling, and if it doesn't appear, re-clicks the input to nudge Owl's
autocomplete into reopening against the value already there — a
decision made directly off the Playwright trace timeline, not
speculation.

**Q: What's the "read the trace, don't guess" workflow in practice?**
A: `npx playwright show-trace <path>` (or extracting `*.trace` and
grepping for `"type":"before"` entries) gives an exact timestamped list
of every action Playwright took, including the selector it waited on and
how long. Several fixes in this project came directly from reading a
trace line like "32.4s: waiting for
`.o-autocomplete--dropdown-menu ... 'QA Shelf A'`" and seeing it was
still pending at the 60s timeout — that tells you precisely which step
hung, rather than inferring it from the stack trace alone.

**Q: Why does `InvoicePage.fillBillDateIfRequired()` wait for the
`<input>` instead of checking for it instantly?**
A: An instant `dateInput.count()` check races the field's lazy render:
on a vendor bill created via `action_create_invoice`, the Bill Date
field can genuinely not exist in the DOM *yet* when the check runs, not
because it's a different (read-only button) widget. Treating
"hasn't rendered yet" the same as "rendered read-only, skip filling"
left required bills permanently stuck in Draft — confirmed by checking
`account_move.state` directly. The fix gives the real `<input>` a
bounded `waitFor({ state: "attached" })` before concluding it will never
appear.

**Q: How do you handle Odoo's readonly-vs-input date-field duality?**
A: A date field that already has a value can render as a plain
read-only `<button>` (not an `<input>`) until clicked into, which is a
genuinely different DOM shape from the empty, editable `<input>` case.
The fix checks for the `<input>`'s *existence* (with the bounded wait
above) before deciding whether to fill it — if it never appears, the
field is assumed already populated and the step is a no-op.

**Q: Two independent browser contexts in one test — why, and how?**
A: The Multi-Company and Approval Workflow specs need two genuinely
separate logged-in sessions (different companies / different
permission levels) open at once to prove isolation, not just that
`company_id` got set correctly. `browser.newContext({ baseURL })`
creates an isolated cookie jar per persona; each gets its own `page`,
and the test cross-checks what one session's Sales list search can (or
can't) see of the other's records.

**Q: What's `createDbClient()` and why query Postgres directly from a
Playwright test?**
A: A thin `pg.Client` wrapper pointed at the Docker-published Postgres
port. UI assertions only prove the screen looked right; the DB query is
the actual source of truth for "did the business transaction really
happen correctly" — e.g., confirming a credit note's `amount_total`
really matches the original invoice's, not just that the UI showed a
plausible-looking number.

**Q: Any example of fixing the root cause instead of papering over a
retry?**
A: The Inventory Adjustment page wrote the target counted quantity onto
whichever `stock.quant` row `search_read` happened to return first,
ignoring that Odoo can hold *more than one* quant row for the same
product+location (on-hand is their sum). This silently applied the
wrong delta whenever a second row existed. The fix sums the other rows
and adjusts only the first by whatever makes the total converge on the
target — a correctness fix, not a timing one, found by directly
comparing expected vs. actual quantities in Postgres until the
arithmetic didn't add up.
