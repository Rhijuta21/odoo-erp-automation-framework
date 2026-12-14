# AI Agentic Testing

Claude-backed agentic UI testing for Odoo 20. Instead of a scripted
sequence of locators and clicks, a test states a goal in plain English
("create a quotation for customer X, add product Y, confirm it") and
Claude decides -- step by step, in a real browser -- which element to
click or fill next.

## Why this exists (and how it stays trustworthy)

Letting an LLM drive the keyboard/mouse only has value if its claim of
success is actually checked. This module deliberately splits those two
concerns:

- **The agent decides the path.** It reasons over a snapshot of the
  current page's interactive elements and picks the next action. It has
  no knowledge of CSS selectors, model names, or this repo's page
  objects -- just what's visibly clickable/fillable right now.
- **A deterministic check decides the outcome.** Every test queries the
  Postgres database directly afterwards (the same pattern as
  `database-validation/` and every Playwright/Selenium suite in this
  repo) to confirm the actual business record exists in the expected
  state. The agent's own "it worked" summary is logged for the report,
  never trusted as the assertion.

This mirrors how the rest of the repo treats flaky UI signals: the UI is
driven however is most convenient, but what's *asserted* always comes
from the database.

## How the loop works

1. `captureInteractiveElements()` ([src/domSnapshot.ts](src/domSnapshot.ts)) walks the page for every
   visible button/link/input/select/textarea and returns a numbered list
   with its text, placeholder, and value -- small enough to send to
   Claude on every turn, and index-addressable so the agent's tool calls
   reference `click(index: 7)` rather than inventing a selector.
2. [src/agent.ts](src/agent.ts)'s `runAgenticGoal()` sends that snapshot plus the goal to
   Claude with a fixed tool set (`click`, `fill`, `press_key`,
   `navigate`, `wait`, `finish`), executes whichever single tool Claude
   calls back, re-snapshots, and repeats.
3. The run ends when Claude calls `finish` (success or failure) or a
   step budget (`maxSteps`, default 25) is hit.

Element indices are **not** stable across turns -- Owl re-renders the
DOM on nearly every interaction, so the agent is explicitly instructed
to act only on the most recent snapshot, never a cached one.

## Running

```bash
cd ai-agentic-testing
npm install
cp .env.example .env   # fill in ANTHROPIC_API_KEY
npm test
```

Requires a real `ANTHROPIC_API_KEY` -- there is no mocked/offline mode,
since the entire point is exercising Claude's real decision-making
against the live app. `ANTHROPIC_MODEL` defaults to `claude-sonnet-5`.

## Extending

Add a new natural-language scenario the same way
[tests/agenticQuotation.spec.ts](tests/agenticQuotation.spec.ts) does: log in with the normal scripted
helper (login itself isn't worth delegating to the agent), call
`runAgenticGoal(page, "<goal>")`, then write a plain SQL check against
the expected outcome.
