# Behavioral Interview Prep — STAR Stories

Every story below is drawn from real events on this project, not
invented for interview purposes.

## "Tell me about a time you found a bug that wasn't where you expected."

**Situation:** An Inventory Management test asserted an on-hand quantity
of 60 but the database showed 80.

**Task:** Figure out whether the test's expected value was wrong or the
application had a real bug, without just re-running it and hoping it
passed.

**Action:** Instead of adjusting the assertion or adding a retry, I
traced the actual `stock_move` rows for that product in Postgres. That
showed two draft receipt pickings had been created for what should have
been one "New" click — the receipt was still stuck in Draft, so the
"100 units received" the test's math depended on had never actually
happened.

**Result:** The real fix was eliminating the two-click UI race entirely
(creating the record via a single atomic API call instead), not
adjusting the quantity math, which would have just hidden a genuine
data-integrity bug behind a passing test.

## "Tell me about a time you had to decide whether to take a
destructive action."

**Situation:** Mid-project, a shared test database had accumulated
enough historical data that Odoo's UI was visibly slowing down, causing
previously-stable tests to start timing out.

**Task:** Decide whether resetting the database was the right call,
without just doing it unilaterally.

**Action:** I diagnosed the slowdown as likely environment degradation,
but rather than reset a shared resource on my own judgment, I explained
the trade-off clearly to the user — what resetting would fix, what it
would destroy — and asked directly. When the first answer was "no," I
respected that and kept working around it with more resilient test
logic instead. When new information (the same flakiness appearing in
an unrelated, previously-stable test) made a stronger case, I re-raised
it, and only reset once explicitly told to.

**Result:** The reset surfaced a second, unrelated real bug immediately
(a CLI-initialized database's admin login password isn't the master
password) that I fixed and documented, and the explicit back-and-forth
meant the user stayed in control of a genuinely irreversible decision
the whole time.

## "Tell me about a time your first fix for a bug wasn't actually the
root cause."

**Situation:** A Selenium test's quantity-dependent assertion kept
failing with what looked like a UI timing issue — a state label never
appearing within the wait window.

**Task:** Avoid just increasing the timeout and calling it fixed.

**Action:** I checked the actual order total in the database rather than
assuming the wait was simply too short. The total was exactly what
you'd get from a quantity of 1, not the 10 the test specified — meaning
a multi-digit number typed via simulated keystrokes had raced the
field's own recompute-on-keystroke behavior and silently dropped a
digit. The order had legitimately never crossed the approval threshold
with only 1 unit ordered, so the state the test was waiting for was
never going to appear — not because of a wait timeout, but because the
underlying business condition the test expected was never actually
true.

**Result:** The fix was setting the field's value atomically via its
native property setter instead of simulating keystrokes — a completely
different class of fix than "wait longer," which would never have
resolved it.

## "Tell me about a time you had to push back on your own earlier
diagnosis."

**Situation:** After several flaky test failures in a row, I'd settled
on "this is likely accumulated test-data bloat slowing the environment
down" as the explanation and recommended a database reset to the user.

**Task:** Stay honest when that diagnosis turned out to be wrong.

**Action:** After the reset, the exact same class of failure recurred
on a completely fresh, empty database. Rather than defend the original
theory or quietly keep debugging, I explicitly told the user the
root-cause theory had been disproven, and kept investigating until I
found the actual cause (a stale selector broken by a pending-count
label change, and separately, a missing "Mark as To Do" step).

**Result:** Being upfront that my first explanation was wrong, rather
than letting a plausible-sounding but incorrect theory stand, kept the
debugging process honest and ultimately led to the real fixes faster
than continuing to chase the original theory would have.

## "Tell me about a time you had to balance thoroughness against moving
forward."

**Situation:** While verifying the CI bootstrap script, an unrelated
Docker Desktop outage (the whole daemon was down, not just the Odoo
container) caused every single test in a full-suite run to fail with
connection-refused errors.

**Task:** Not waste time debugging eight "failing" tests that weren't
actually broken.

**Action:** I noticed the failure pattern was identical and immediate
across every test in the suite — a strong signal of an environment
problem, not eight independent test bugs. I checked Docker's status
directly, confirmed the daemon itself was down, restarted it, waited for
the containers to come back healthy, and only then re-ran the suite.

**Result:** The full suite passed cleanly once the real, unrelated
infrastructure issue was resolved — avoiding a wasted debugging session
chasing symptoms of a problem that had nothing to do with the code.

## "Tell me about a time you had to communicate uncertain or incomplete
status honestly."

**Situation:** Asked directly whether the overall project was
"completed."

**Task:** Give an accurate answer rather than a reassuring one.

**Action:** I gave a clear breakdown of what was fully done and verified
(six business workflows across four testing layers, all committed) 
versus what hadn't been started yet (the AI agentic module, CI/CD, and
interview documentation) rather than rounding up to "basically done."

**Result:** The user had an accurate picture to plan the remaining work
around, instead of discovering the gap later.
