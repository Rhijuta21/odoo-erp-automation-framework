import { test, expect } from "@playwright/test";
import { loginAs } from "../src/login";
import { runAgenticGoal } from "../src/agent";
import { createDbClient } from "../src/dbClient";

const DB = process.env.ODOO_DB ?? "odoo_qa";
const BUSINESS_ADMIN = "qa.business.admin@example.test";
const PASSWORD = "QaTest@12345";

test.describe("Agentic Testing @ai", () => {
  // Claude makes several round-trips (one per UI step); give it real room.
  test.setTimeout(180_000);

  test("Claude independently drives a quotation to Confirmed from a natural-language goal alone", async ({
    page,
  }) => {
    await loginAs(page, DB, BUSINESS_ADMIN, PASSWORD);

    const startedAt = new Date();

    const result = await runAgenticGoal(
      page,
      "Create a new sales quotation for the customer 'QA Customer One'. Add one order line for the product " +
        "with internal reference 'QA-WIDGET-STD', quantity 3. Save the quotation, then confirm the order so it " +
        "becomes a sales order. Finish once the order is confirmed.",
      {
        onStep: (step) => {
          // eslint-disable-next-line no-console
          console.log(`[agent step ${step.stepNumber}] ${step.reasoning || "(no reasoning given)"}`);
          // eslint-disable-next-line no-console
          console.log(`  -> ${step.toolName}(${JSON.stringify(step.toolInput)}) :: ${step.toolOutput}`);
        },
      }
    );

    expect(result.success, `Agent did not report success: ${result.summary}`).toBe(true);

    // The agent decided the UI path; here we independently verify the
    // actual business outcome in the database, the same way every other
    // workflow in this repo is verified -- the agent's own "it worked"
    // claim is not trusted on its own.
    const client = createDbClient();
    await client.connect();
    try {
      const { rows } = await client.query(
        `SELECT so.id, so.name, so.state, sol.product_uom_qty
         FROM sale_order so
         JOIN sale_order_line sol ON sol.order_id = so.id
         JOIN product_product pp ON pp.id = sol.product_id
         JOIN res_partner rp ON rp.id = so.partner_id
         WHERE rp.name = $1 AND pp.default_code = $2 AND so.create_date >= $3
         ORDER BY so.id DESC LIMIT 1`,
        ["QA Customer One", "QA-WIDGET-STD", startedAt]
      );

      expect(rows.length, "no matching sale order found in the database after the agent run").toBe(1);
      expect(rows[0].state).toBe("sale");
      expect(Number(rows[0].product_uom_qty)).toBe(3);
    } finally {
      await client.end();
    }
  });
});
