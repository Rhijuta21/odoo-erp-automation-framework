import Anthropic from "@anthropic-ai/sdk";
import { Page } from "@playwright/test";
import { captureContext, captureInteractiveElements } from "./domSnapshot";
import { AGENT_TOOLS, executeTool } from "./tools";

export interface AgentStep {
  stepNumber: number;
  reasoning: string;
  toolName: string;
  toolInput: Record<string, unknown>;
  toolOutput: string;
}

export interface AgentRunResult {
  success: boolean;
  summary: string;
  steps: AgentStep[];
}

export interface AgentOptions {
  model?: string;
  maxSteps?: number;
  /** Called after every step -- the test spec uses this to print a live
   * trace rather than only finding out what happened after the run ends
   * (or times out). */
  onStep?: (step: AgentStep) => void;
}

const SYSTEM_PROMPT = `You are a QA agent driving a real web browser against a live Odoo 20 ERP instance to accomplish a stated goal.

Each turn you receive:
- The current page's URL, title and breadcrumb.
- A numbered list of every visible interactive element (buttons, links, inputs, selects) with its text/placeholder/value.

You respond by calling exactly one tool per turn. After each action the page is re-snapshotted and sent back to you -- element indices are NOT stable across turns, always act on the most recent snapshot.

Guidelines:
- Odoo's UI is a single-page app: after a click, wait briefly and expect a fresh snapshot rather than assuming instant navigation.
- Many2one/autocomplete fields (e.g. selecting a customer or product): fill the field with a search term, then look for a dropdown option in the NEXT snapshot and click it -- don't assume typing alone selects a value.
- If a goal state (the record you expect) doesn't appear after a reasonable number of attempts, call finish with success=false and explain what blocked you, rather than looping indefinitely.
- Call finish as soon as the goal is genuinely accomplished -- don't keep exploring once it's done.
- Briefly state your reasoning in your text response before each tool call -- this is logged for the test report.`;

/**
 * Drives a goal to completion by looping: snapshot the page -> ask
 * Claude for exactly one next action -> execute it -> repeat. The agent
 * decides the path (which fields, which buttons, in what order); it does
 * NOT decide whether the outcome was correct -- that's left to the
 * caller's own deterministic checks (DB validators, same as every other
 * workflow in this repo), since an LLM asserting on its own actions is
 * exactly the kind of non-deterministic check this repo's other suites
 * deliberately avoid.
 */
export async function runAgenticGoal(page: Page, goal: string, options: AgentOptions = {}): Promise<AgentRunResult> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error(
      "ANTHROPIC_API_KEY is not set. The agentic runner calls the real Claude API to decide each UI action -- " +
        "set this env var (see .env.example) before running these tests."
    );
  }

  const client = new Anthropic({ apiKey });
  const model = options.model ?? process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5";
  const maxSteps = options.maxSteps ?? 25;

  const messages: Anthropic.MessageParam[] = [
    {
      role: "user",
      content: `Goal: ${goal}\n\n${await renderSnapshot(page)}`,
    },
  ];

  const steps: AgentStep[] = [];

  for (let stepNumber = 1; stepNumber <= maxSteps; stepNumber++) {
    const response = await client.messages.create({
      model,
      max_tokens: 1024,
      system: SYSTEM_PROMPT,
      tools: AGENT_TOOLS,
      messages,
    });

    messages.push({ role: "assistant", content: response.content });

    const reasoning = response.content
      .filter((block): block is Anthropic.TextBlock => block.type === "text")
      .map((block) => block.text)
      .join(" ")
      .trim();

    const toolUse = response.content.find((block): block is Anthropic.ToolUseBlock => block.type === "tool_use");

    if (!toolUse) {
      // Claude responded with only text (no tool call) -- nudge it back
      // toward the required protocol rather than silently stalling.
      messages.push({
        role: "user",
        content: "You must call exactly one tool each turn. Call a tool now, or call finish if you're done.",
      });
      continue;
    }

    const result = await executeTool(page, toolUse.name, toolUse.input as Record<string, unknown>);

    const step: AgentStep = {
      stepNumber,
      reasoning,
      toolName: toolUse.name,
      toolInput: toolUse.input as Record<string, unknown>,
      toolOutput: result.output,
    };
    steps.push(step);
    options.onStep?.(step);

    if (result.finished) {
      return { success: result.finished.success, summary: result.finished.summary, steps };
    }

    messages.push({
      role: "user",
      content: [
        {
          type: "tool_result",
          tool_use_id: toolUse.id,
          content: `${result.output}\n\n${await renderSnapshot(page)}`,
        },
      ],
    });
  }

  return {
    success: false,
    summary: `Did not finish within ${maxSteps} steps.`,
    steps,
  };
}

async function renderSnapshot(page: Page): Promise<string> {
  const context = await captureContext(page);
  const elements = await captureInteractiveElements(page);
  const elementLines = elements
    .map((el) => {
      const label = el.text || el.placeholder || el.name || "";
      const disabled = el.disabled ? " [disabled]" : "";
      return `  [${el.index}] <${el.tag}${el.role ? ` role=${el.role}` : ""}> "${label}"${disabled}`;
    })
    .join("\n");
  return `${context}\n\nInteractive elements:\n${elementLines}`;
}
