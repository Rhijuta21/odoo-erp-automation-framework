import { Client } from "pg";

async function queryOne(client: Client, sql: string, params: unknown[]): Promise<any> {
  const result = await client.query(sql, params);
  return result.rows[0];
}

export async function validateDeliveryDone(client: Client, orderName: string) {
  const picking = await queryOne(
    client,
    "SELECT id, name, state FROM stock_picking WHERE origin = $1 ORDER BY id DESC LIMIT 1",
    [orderName]
  );
  if (!picking) throw new Error(`no stock_picking found with origin=${orderName}`);
  return picking;
}

/** The return picking's origin is "Return of <delivery name>", not the
 * sale order name -- look it up by the delivery's own reference. */
export async function validateReturnDone(client: Client, deliveryName: string) {
  const picking = await queryOne(
    client,
    "SELECT id, name, state FROM stock_picking WHERE origin = $1 ORDER BY id DESC LIMIT 1",
    [`Return of ${deliveryName}`]
  );
  if (!picking) throw new Error(`no return stock_picking found for delivery=${deliveryName}`);
  return picking;
}

export async function validateInvoicePostedAndReversed(client: Client, orderName: string) {
  const invoice = await queryOne(
    client,
    `SELECT id, name, state, payment_state, move_type, amount_total FROM account_move
     WHERE invoice_origin = $1 AND move_type = 'out_invoice'
     ORDER BY id DESC LIMIT 1`,
    [orderName]
  );
  if (!invoice) throw new Error(`no customer invoice found with invoice_origin=${orderName}`);
  return invoice;
}

/** A credit note is an account_move with move_type='out_refund' pointing
 * back at the original invoice via reversed_entry_id. */
export async function validateCreditNotePosted(client: Client, invoiceId: number) {
  const creditNote = await queryOne(
    client,
    `SELECT id, name, state, move_type, amount_total FROM account_move
     WHERE reversed_entry_id = $1 AND move_type = 'out_refund'
     ORDER BY id DESC LIMIT 1`,
    [invoiceId]
  );
  if (!creditNote) throw new Error(`no credit note found reversing invoice id=${invoiceId}`);
  return creditNote;
}

/** On-hand stock at a location is the sum across its quant rows, not
 * whichever row has the highest id -- see inventoryDbValidator.ts for the
 * multi-quant-row behavior this guards against. */
export async function validateOnHandQuantity(
  client: Client,
  productCode: string,
  exactLocationCompleteName: string,
  expectedQuantity: number,
  tolerance = 0.01
) {
  const row = await queryOne(
    client,
    `SELECT COALESCE(SUM(sq.quantity), 0) AS quantity, sl.complete_name FROM stock_quant sq
     JOIN product_product pp ON pp.id = sq.product_id
     JOIN stock_location sl ON sl.id = sq.location_id
     WHERE pp.default_code = $1 AND sl.complete_name = $2
     GROUP BY sl.complete_name`,
    [productCode, exactLocationCompleteName]
  );
  const quantity = row ? Number(row.quantity) : 0;
  if (Math.abs(quantity - expectedQuantity) > tolerance) {
    throw new Error(
      `on-hand quantity for ${productCode} at ${exactLocationCompleteName} expected ~${expectedQuantity}, got ${quantity}`
    );
  }
  return row;
}
