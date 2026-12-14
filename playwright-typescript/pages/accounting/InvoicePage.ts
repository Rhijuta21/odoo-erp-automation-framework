import { Locator, Page } from "@playwright/test";
import { BasePage } from "../common/BasePage";

export class InvoicePage extends BasePage {
  readonly postButton: Locator;
  readonly registerPaymentButton: Locator;
  readonly createPaymentButton: Locator;
  readonly creditNoteButton: Locator;
  readonly reverseButton: Locator;

  constructor(page: Page) {
    super(page);
    this.postButton = page.getByRole("button", { name: "Confirm" });
    this.registerPaymentButton = page.getByRole("button", { name: "Pay", exact: true });
    this.createPaymentButton = page.getByRole("button", { name: "Create Payment" });
    this.creditNoteButton = page.getByRole("button", { name: "Credit Note" });
    this.reverseButton = page.getByRole("button", { name: "Reverse", exact: true });
  }

  /** Vendor bills created via action_create_invoice land with Bill Date
   * empty (required field) -- posting silently fails validation and stays
   * Draft unless it's filled first. Customer invoices and credit notes
   * (Reverse) auto-populate this, so the empty check makes this a no-op
   * there. When already populated, Odoo can instead render the field as a
   * plain read-only button (not an <input>) until clicked into -- but
   * that element can also just not have rendered *yet*, so give the real
   * <input> a bounded wait to show up before concluding it never will;
   * an instant zero-wait count() check races the lazy render and wrongly
   * treats "hasn't rendered yet" the same as "rendered read-only". */
  async fillBillDateIfRequired() {
    const dateInput = this.page.locator('.o_field_widget[name="invoice_date"] input');
    const hasInput = await dateInput
      .first()
      .waitFor({ state: "attached", timeout: 5_000 })
      .then(() => true)
      .catch(() => false);
    const currentValue = hasInput ? await dateInput.inputValue().catch(() => "") : "not-empty";
    if (currentValue === "") {
      const today = new Date();
      const formatted = `${String(today.getMonth() + 1).padStart(2, "0")}/${String(today.getDate()).padStart(2, "0")}/${today.getFullYear()}`;
      await dateInput.click();
      // .fill() bypasses real keystrokes, which this masked date widget
      // ignores; type it for real, then Enter to confirm the calendar
      // popup's highlighted day (Escape cancels the edit instead).
      await dateInput.pressSequentially(formatted, { delay: 50 });
      await this.page.keyboard.press("Enter");
    }
  }

  /**
   * The server-side post can succeed while the client stays stuck
   * rendering (observed with many near-identical bills piled up from
   * repeated test runs -- Odoo's duplicate-bill detection banner seems to
   * bog down the post-confirm re-render). Reload once if "Posted" doesn't
   * show up quickly, rather than trusting the UI alone.
   */
  async post() {
    await this.fillBillDateIfRequired();
    await this.postButton.click();

    // Once truly posted, the Draft-only "Confirm" button is replaced by
    // Posted-state actions (Pay/Reset to Draft/etc) -- its disappearance is
    // a reliable signal, unlike the "Posted" stepper label which is always
    // present in the DOM regardless of current state.
    const settled = await this.postButton
      .waitFor({ state: "hidden", timeout: 10_000 })
      .then(() => true)
      .catch(() => false);
    if (!settled) {
      await this.page.reload();
      await this.postButton.waitFor({ state: "hidden", timeout: 15_000 });
    }
  }

  async registerPayment() {
    await this.registerPaymentButton.click();
    await this.createPaymentButton.click();
  }

  async getPaymentState(): Promise<string> {
    const ribbon = this.page.getByText(/^(Not Paid|Paid|Partially Paid|In Payment|Reversed)$/);
    return (await ribbon.first().innerText()).trim();
  }

  /**
   * Opens the Credit Note wizard on a posted invoice, picks the plain
   * "Reverse" action (a pure refund, as opposed to "Reverse and Create
   * Invoice"), and posts the resulting draft credit note. Navigates the
   * page to the new credit note record -- callers should re-read state
   * (name/state) only after this resolves.
   */
  async createCreditNote() {
    await this.creditNoteButton.click();
    await this.reverseButton.click();
    // Reverse navigates to the newly created draft credit note record --
    // without waiting for the wizard's modal backdrop to actually clear,
    // the very next click (inside post()) can land on dead space behind
    // it and hang indefinitely instead of erroring.
    await this.page.locator(".modal, .o_dialog").waitFor({ state: "hidden", timeout: 15_000 }).catch(() => {});
    await this.postButton.waitFor({ state: "visible", timeout: 15_000 });
    await this.post();
  }

  async getReference(): Promise<string> {
    return (await this.page.locator(".o_field_widget[name='name'] span").first().innerText()).trim();
  }
}
