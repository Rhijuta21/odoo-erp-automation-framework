import { Locator, Page } from "@playwright/test";
import { BasePage } from "../common/BasePage";

export class InvoicePage extends BasePage {
  readonly postButton: Locator;
  readonly registerPaymentButton: Locator;
  readonly createPaymentButton: Locator;

  constructor(page: Page) {
    super(page);
    this.postButton = page.getByRole("button", { name: "Confirm" });
    this.registerPaymentButton = page.getByRole("button", { name: "Pay", exact: true });
    this.createPaymentButton = page.getByRole("button", { name: "Create Payment" });
  }

  async post() {
    await this.postButton.click();
  }

  async registerPayment() {
    await this.registerPaymentButton.click();
    await this.createPaymentButton.click();
  }

  async getPaymentState(): Promise<string> {
    const ribbon = this.page.getByText(/^(Not Paid|Paid|Partially Paid|In Payment|Reversed)$/);
    return (await ribbon.first().innerText()).trim();
  }
}
