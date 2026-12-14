import { Page } from "@playwright/test";

/**
 * Logging in itself isn't the interesting part of an agentic demo (it's
 * the same two fields and a button every time) -- do it with a plain
 * scripted step, the same as every other suite in this repo, and hand
 * the browser to the agent only for the actual business task that's
 * worth letting an LLM improvise through.
 */
export async function loginAs(page: Page, db: string, login: string, password: string): Promise<void> {
  await page.goto(`/web/login?db=${db}`);
  await page.locator("#login").fill(login);
  await page.locator("#password").fill(password);
  await page.locator("button[type='submit']").click();
  await page.locator(".o_main_navbar").waitFor({ state: "visible", timeout: 15_000 });
}
