import { Locator, Page } from "@playwright/test";

/** The one query every snapshot/resolve call must agree on -- indices are
 * only meaningful because both sides enumerate the DOM in this same
 * order. Deliberately plain tags/role, not deep semantic matching: the
 * agent reasons from the text/attributes we report, not from guessing
 * at a framework's internal component structure. */
const INTERACTIVE_SELECTOR =
  "button, a, input, select, textarea, [role='button'], [role='menuitem'], [role='tab']";

export interface InteractiveElement {
  index: number;
  tag: string;
  role: string | null;
  text: string;
  placeholder: string | null;
  value: string | null;
  name: string | null;
  disabled: boolean;
}

/**
 * Captures a compact, LLM-friendly list of every visible interactive
 * element on the page, in DOM order. This -- not screenshots, not raw
 * HTML -- is what the agent reasons over: small enough to fit cheaply in
 * context every step, and index-addressable so the agent's tool calls
 * ("click element 7") don't need to invent brittle CSS selectors of
 * their own.
 */
export async function captureInteractiveElements(page: Page): Promise<InteractiveElement[]> {
  const handles = await page.locator(INTERACTIVE_SELECTOR).all();
  const elements: InteractiveElement[] = [];

  for (let index = 0; index < handles.length; index++) {
    const locator = handles[index];
    const visible = await locator.isVisible().catch(() => false);
    if (!visible) continue;

    const info = await locator.evaluate((el) => {
      const element = el as HTMLElement;
      const tag = element.tagName.toLowerCase();
      const text = (element.innerText || (element as HTMLInputElement).value || "").trim().slice(0, 120);
      return {
        tag,
        role: element.getAttribute("role"),
        text,
        placeholder: element.getAttribute("placeholder"),
        value: (element as HTMLInputElement).value ?? null,
        name: element.getAttribute("name"),
        disabled: (element as HTMLInputElement).disabled === true || element.getAttribute("aria-disabled") === "true",
      };
    });

    elements.push({ index, ...info });
  }

  return elements;
}

/** Resolves an element reported by captureInteractiveElements() back to a
 * live Locator. Only valid against the SAME page state the snapshot was
 * taken from -- the agent must re-snapshot after any action that changes
 * the DOM (a click, a navigation, a filled field triggering a re-render)
 * before issuing its next tool call, since indices aren't stable across
 * renders. */
export function resolveElement(page: Page, index: number): Locator {
  return page.locator(INTERACTIVE_SELECTOR).nth(index);
}

/** A short textual summary of the page (URL + title + breadcrumb-ish
 * header) to orient the agent alongside the element list, since element
 * text alone doesn't say *which* record/view is currently open. */
export async function captureContext(page: Page): Promise<string> {
  const url = page.url();
  const title = await page.title().catch(() => "");
  const breadcrumb = await page
    .locator(".o_breadcrumb")
    .first()
    .innerText()
    .catch(() => "");
  return `URL: ${url}\nTitle: ${title}\nBreadcrumb: ${breadcrumb.replace(/\n/g, " / ")}`;
}
