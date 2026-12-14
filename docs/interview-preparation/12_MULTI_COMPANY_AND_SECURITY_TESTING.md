# Multi-Company & Security Testing — Interview Prep

## Q&A

**Q: What's the difference between testing that a permission is
"hidden" vs. that it's "enforced"?**
A: A hidden permission means the UI doesn't show a button/field to an
unauthorized user — easy to bypass if you know the underlying action.
An enforced permission means the backend itself refuses or no-ops the
action regardless of how it's invoked. This project tests the stronger
claim wherever the business process depends on it: the Approval
Workflow test calls `button_approve` directly via JSON-RPC as an
unauthorized user and asserts the order's state *doesn't change* — not
that the UI lacks a button.

**Q: You found that `button_approve` doesn't throw for an unauthorized
caller. Is that a bug?**
A: Not necessarily — many Odoo action methods are written to
gracefully no-op for a caller without sufficient rights rather than
raise, which is a defensible design choice (it avoids leaking
information via distinguishable error types, for one). What matters for
testing is not assuming either behavior — confirm empirically which one
a given method actually does, then assert on the *actual* resulting
state, not on whether an exception theory you haven't verified holds.

**Q: How do you prove multi-company data isolation beyond "`company_id`
is set correctly"?**
A: Two independent sessions, each scoped to a different company, each
create their own order, then cross-check: a `search_read` for the
*other* company's order id must come back empty — not an access error,
empty. That's a materially stronger claim: it proves Odoo's record rule
filters query results at the database/ORM layer, not merely that
direct-by-id access throws. A test that only checked `company_id` could
pass even if record rules were completely misconfigured, as long as the
field itself got written correctly at creation time.

**Q: Why two separate browser sessions/API contexts rather than one
session switching company context?**
A: Odoo users can be scoped to only ever see one company
(`allowed_company_ids`), which is the more realistic and more strictly
testable scenario — a single admin-like user switching between allowed
companies doesn't prove the same thing, since an admin typically has
`allowed_company_ids` covering all companies already. Using two
genuinely separate personas, each restricted to their own company from
creation, removes any ambiguity about whether isolation is being
enforced or just not exercised.

**Q: What's the risk of testing permissions with an over-privileged
QA persona?**
A: You can end up "proving" a workflow succeeds without proving the
*gate* that's supposed to exist actually exists — an Administrator-
level user can typically both create and approve, so a test driven
entirely by one Administrator persona would never exercise the
rejection path at all. This project deliberately seeds a
Purchase/User-only persona (`qa.purchase.requester`) specifically so
the "above-threshold order cannot self-approve" assertion has a real
unauthorized caller to test against, not a hypothetical one.

**Q: How would you test for a *missing* restriction — i.e., proving
something is correctly blocked that someone might assume is open?**
A: Attempt the exact action as the restricted persona and assert on the
actual resulting state (not just "no exception was thrown," since a
silent no-op and a genuine success look identical from a thrown-or-not
perspective). This project's Approval Workflow and Multi-Company tests
both follow this shape: do the restricted thing, then independently
verify via the database whether it actually took effect.

**Q: Why does the seeded "Company2 User" have only "Sales/User: All
Documents" rights rather than broader access?**
A: To mirror a realistic scoped role and make the isolation test
meaningful — a persona with broad rights across modules would make it
unclear whether a failed cross-company read was blocked by company
scoping specifically or by a module permission that happened to also
apply. A narrowly-scoped persona isolates the variable the test is
actually trying to prove.

**Q: What's a realistic next step to deepen security coverage here?**
A: Field-level access tests (can a Sales/User read or write accounting
fields they shouldn't see at all, not just workflow-action
restrictions), and testing that a reduced-rights persona can't escalate
by calling a *different* method that achieves the same effect as the
blocked one (e.g., writing `state` directly via `write()` instead of
calling the gated button method) — this project's tests check the
specific action path used in the UI, not every possible RPC route to
the same outcome.
