# AI Agentic Testing — Interview Prep

## Q&A

**Q: What does "agentic testing" mean here, concretely?**
A: A test states a goal in plain English ("create a quotation for
customer X, add product Y, confirm it") instead of a scripted sequence
of locators. Claude receives a snapshot of the page's interactive
elements each turn, decides the next single action (click/fill/wait/
navigate/finish), and that loop repeats until the goal is done or a
step budget is hit. The agent improvises the path; it does not decide
whether the outcome was correct.

**Q: Why not let the LLM also decide whether the test passed?**
A: Because that reintroduces exactly the non-determinism this repo's
other three layers were built to avoid. An LLM grading its own work is
a weak signal — it can be confidently wrong about whether a record
actually got created correctly. Every agentic test in this repo ends
with a plain SQL query against Postgres, the same pattern as every
other workflow, specifically so the thing being asserted on is never
the agent's own narrative.

**Q: How does the agent "see" the page without a screenshot or raw
HTML?**
A: `captureInteractiveElements()` walks the DOM for every visible
button/link/input/select/textarea and returns a compact, numbered list
with each element's tag, ARIA role, and visible text/placeholder/value.
This is small enough to send to Claude on every turn (unlike a full
accessibility tree or a screenshot) and index-addressable, so the
agent's tool calls reference `click(index: 7)` instead of inventing a
brittle CSS selector of its own.

**Q: Why are element indices not stable across turns?**
A: Odoo's Owl framework re-renders the DOM on nearly every interaction.
An index captured in one snapshot can point at a completely different
element — or nothing — by the next turn. The system prompt explicitly
instructs the agent to act only on the *most recent* snapshot, and the
loop always re-snapshots after every action before asking for the next
one; there's no cached state the agent could stale-read.

**Q: How did you verify a framework like this actually works, without
burning API calls on every debugging iteration?**
A: By testing the snapshot/tool-execution plumbing directly against the
live Odoo instance with hand-written tool calls simulating what Claude
would send — bypassing the LLM entirely. That caught a real design
question early: a dropdown autocomplete option and the `<input>` you
just typed into can both report the exact same visible text ("QA
Customer One"), and a naive text-only match can't tell them apart. The
actual framework disambiguates by tag and ARIA role (`<input
role=combobox>` vs `<a role=option>`), which an LLM reasons about far
better than a string-matching script does — confirming the design
choice to always report tag+role, not just text, was the right one.

**Q: What's the hardest part of building a reliable agent loop like
this?**
A: Giving the agent enough context to recover from its own mistakes
without hand-holding it through every click. The tool executor reports
failures as plain text results (`"Action failed: locator.click:
Timeout..."`) rather than throwing and aborting the run — a wrong click
is information the agent should reason about and retry differently
(wrong index, needs a re-snapshot), not a hard stop. The system prompt
also explicitly calls out Odoo-specific gotchas (autocomplete fields
need a fill-then-click-the-dropdown-option two-step; the SPA needs a
beat to re-render after a click) that a generic "drive a browser" agent
wouldn't know without being told.

**Q: Why cap the agent at a fixed number of steps (`maxSteps`)?**
A: Without a budget, a stuck agent (repeatedly clicking something that
never produces the expected next state) would loop indefinitely,
burning API calls with no forward progress and no clean failure signal.
Hitting the cap returns a clear "did not finish within N steps" result
instead, which is itself useful diagnostic information logged in the
test report.

**Q: How would this scale to testing dozens of scenarios?**
A: Each scenario is just a new natural-language goal string plus its own
DB assertion — the agent loop and snapshot/tool machinery are entirely
reusable. The real scaling cost is API spend and run time (each step is
a full Claude round-trip), which is why the CI workflow for this suite
runs on a weekly schedule rather than on every push, unlike the other
three layers.

**Q: What are the real limitations of this approach today?**
A: It's slower and costs real money per run compared to a scripted
test, and it's inherently less deterministic — the same goal could, in
principle, take a different path on a different run (though the DB
assertion catches it if that path produces a wrong outcome). It also
can't exercise multi-session scenarios the way the Multi-Company suite
does; the agent drives one page at a time.
