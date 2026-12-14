import { Page } from "@playwright/test";
import Anthropic from "@anthropic-ai/sdk";
import { resolveElement } from "./domSnapshot";

/** Tool schemas handed to Claude. Deliberately small and literal --
 * "click this element index", not "find the submit button" -- so the
 * agent's reasoning about WHICH element is correct stays visible in its
 * tool call, rather than being hidden inside a second layer of fuzzy
 * matching on our side. */
export const AGENT_TOOLS: Anthropic.Tool[] = [
  {
    name: "click",
    description: "Click the interactive element at the given index from the most recent page snapshot.",
    input_schema: {
      type: "object",
      properties: {
        index: { type: "number", description: "The element's index, as listed in the snapshot." },
      },
      required: ["index"],
    },
  },
  {
    name: "fill",
    description:
      "Set the value of a text input/textarea at the given index. Clears any existing value first. For a many2one/autocomplete field, fill it and then click the matching dropdown option that appears (take a new snapshot first to see it).",
    input_schema: {
      type: "object",
      properties: {
        index: { type: "number", description: "The element's index, as listed in the snapshot." },
        value: { type: "string" },
      },
      required: ["index", "value"],
    },
  },
  {
    name: "press_key",
    description: "Press a keyboard key (e.g. 'Enter', 'Tab', 'Escape') on the currently focused element.",
    input_schema: {
      type: "object",
      properties: {
        key: { type: "string" },
      },
      required: ["key"],
    },
  },
  {
    name: "navigate",
    description: "Navigate the browser to a path or full URL.",
    input_schema: {
      type: "object",
      properties: {
        url: { type: "string", description: "A path (e.g. '/odoo/sales/new') or full URL." },
      },
      required: ["url"],
    },
  },
  {
    name: "wait",
    description: "Wait a short fixed time (milliseconds) for the page to settle after an action, before snapshotting again.",
    input_schema: {
      type: "object",
      properties: {
        milliseconds: { type: "number" },
      },
      required: ["milliseconds"],
    },
  },
  {
    name: "finish",
    description:
      "Declare the goal complete (or unachievable) and stop. Always call this when done -- the run does not end on its own.",
    input_schema: {
      type: "object",
      properties: {
        success: { type: "boolean" },
        summary: { type: "string", description: "What was done, or why it couldn't be completed." },
      },
      required: ["success", "summary"],
    },
  },
];

export interface ToolResult {
  output: string;
  finished?: { success: boolean; summary: string };
}

/** Executes exactly one tool call against the live page. Every branch
 * reports back in plain text (including failures) rather than throwing
 * -- a failed click is information the agent should reason about and
 * recover from (wrong index, needs a re-snapshot, element not actually
 * there yet), not a hard stop for the whole run. */
export async function executeTool(page: Page, name: string, input: Record<string, unknown>): Promise<ToolResult> {
  try {
    switch (name) {
      case "click": {
        const index = input.index as number;
        await resolveElement(page, index).click({ timeout: 10_000 });
        return { output: `Clicked element ${index}.` };
      }
      case "fill": {
        const index = input.index as number;
        const value = String(input.value);
        const locator = resolveElement(page, index);
        await locator.click({ timeout: 10_000 });
        await locator.fill(value, { timeout: 10_000 });
        return { output: `Filled element ${index} with "${value}".` };
      }
      case "press_key": {
        const key = input.key as string;
        await page.keyboard.press(key);
        return { output: `Pressed "${key}".` };
      }
      case "navigate": {
        const url = input.url as string;
        await page.goto(url.startsWith("http") ? url : `${new URL(page.url()).origin}${url}`);
        return { output: `Navigated to ${url}.` };
      }
      case "wait": {
        const ms = Math.min(Number(input.milliseconds) || 1000, 10_000);
        await page.waitForTimeout(ms);
        return { output: `Waited ${ms}ms.` };
      }
      case "finish": {
        const success = Boolean(input.success);
        const summary = String(input.summary ?? "");
        return { output: `Finished: ${summary}`, finished: { success, summary } };
      }
      default:
        return { output: `Unknown tool "${name}".` };
    }
  } catch (error) {
    return { output: `Action failed: ${error instanceof Error ? error.message : String(error)}` };
  }
}
