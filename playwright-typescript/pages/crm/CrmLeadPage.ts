import { Locator, Page } from "@playwright/test";
import { BasePage } from "../common/BasePage";

export class CrmLeadPage extends BasePage {
  readonly newButton: Locator;
  readonly opportunityTitleInput: Locator;
  readonly saveButton: Locator;

  constructor(page: Page) {
    super(page);
    this.newButton = page.getByRole("button", { name: "New", exact: true });
    this.opportunityTitleInput = page.getByPlaceholder("e.g. Product Pricing");
    this.saveButton = page.locator(".o_form_button_save");
  }

  async openLeads() {
    await this.open("/odoo/crm");
    await this.page.locator(".o_menu_sections a", { hasText: "Leads" }).first().click();
    // "networkidle" is an anti-pattern here: Odoo keeps a persistent bus
    // websocket open for notifications, so the network never truly goes
    // idle and this would hang indefinitely. The list becoming visible is
    // sufficient signal that the view has settled.
    await this.page.locator(".o_list_view, .o_list_renderer").first().waitFor({ state: "visible" });
  }

  async createLead(title: string, customerName: string) {
    await this.newButton.click();
    await this.opportunityTitleInput.fill(title);
    await this.selectMany2One("partner_id", customerName);
    await this.saveRecord();
  }

  async selectMany2One(fieldName: string, text: string) {
    const input = this.page.locator(`.o_field_widget[name="${fieldName}"] input`);
    await input.click();
    await input.fill(text);
    await this.page
      .locator(".o-autocomplete--dropdown-menu li.o-autocomplete--dropdown-item", { hasText: text })
      .first()
      .click();
  }

  async saveRecord() {
    if (await this.saveButton.isVisible()) {
      await this.saveButton.click();
    }
  }

  async convertToOpportunity() {
    await this.page.getByRole("button", { name: "Convert to Opportunity" }).click();
    const confirmButton = this.page.getByRole("button", { name: "Create Opportunity" });
    if (await confirmButton.isVisible().catch(() => false)) {
      await confirmButton.click();
    }
  }
}
