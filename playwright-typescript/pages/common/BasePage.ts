import { Page } from "@playwright/test";

export abstract class BasePage {
  constructor(protected readonly page: Page) {}

  async open(path: string) {
    await this.page.goto(path);
  }

  /**
   * Odoo's breadcrumb "back" navigation is inconsistent across record
   * types (a purchase receipt's breadcrumb shows the PO name directly;
   * a sales delivery's shows the generic "Transfers" list instead), so
   * clicking by reference text isn't reliable. Look the record's id up via
   * an authenticated in-page fetch (same session, no extra auth) and
   * navigate straight to its form -- deterministic regardless of
   * breadcrumb structure.
   */
  protected async openRecordByName(model: string, name: string, urlSlug: string) {
    const id = await this.page.evaluate(
      async ({ model, name }) => {
        const response = await fetch("/web/dataset/call_kw", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            jsonrpc: "2.0",
            method: "call",
            params: { model, method: "search_read", args: [[["name", "=", name]], ["id"]], kwargs: {} },
          }),
        });
        const body = await response.json();
        if (body.error) throw new Error(JSON.stringify(body.error));
        return body.result[0].id;
      },
      { model, name }
    );
    await this.open(`/odoo/${urlSlug}/${id}`);
  }
}
