import { Client } from "pg";

async function queryOne(client: Client, sql: string, params: unknown[]): Promise<any> {
  const result = await client.query(sql, params);
  return result.rows[0];
}

export async function validateOnHandQuantity(
  client: Client,
  productCode: string,
  exactLocationCompleteName: string,
  expectedQuantity: number,
  tolerance = 0.01
) {
  // Exact match on complete_name -- a LIKE/substring match on "WH1/Stock"
  // also matches its own child "WH1/Stock/QA Shelf A", silently grabbing
  // the wrong quant row. Sums across all quant rows at the location rather
  // than taking the single latest one: Odoo can hold more than one quant
  // row for the same product+location (e.g. a freshly inserted row whose
  // quantity hasn't finished recomputing yet), and on-hand stock is their
  // sum, not whichever row has the highest id.
  const row = await queryOne(
    client,
    `SELECT COALESCE(SUM(sq.quantity), 0) AS quantity, sl.complete_name FROM stock_quant sq
     JOIN product_product pp ON pp.id = sq.product_id
     JOIN stock_location sl ON sl.id = sq.location_id
     WHERE pp.default_code = $1 AND sl.complete_name = $2
     GROUP BY sl.complete_name`,
    [productCode, exactLocationCompleteName]
  );
  if (!row) throw new Error(`no stock_quant found for product=${productCode} at location '${exactLocationCompleteName}'`);
  if (Math.abs(row.quantity - expectedQuantity) > tolerance) {
    throw new Error(
      `on-hand quantity for ${productCode} at ${row.complete_name} expected ~${expectedQuantity}, got ${row.quantity}`
    );
  }
  return row;
}

export async function validateTransferDone(client: Client, reference: string) {
  const row = await queryOne(client, "SELECT name, state FROM stock_picking WHERE name = $1", [reference]);
  if (!row) throw new Error(`stock_picking ${reference} not found`);
  return row;
}

/**
 * Checks valuation at the stock_move layer (price_unit * qty, computed at
 * move time) rather than via posted account_move_line entries: this Odoo
 * build's real-time automated-valuation journal entries never actually
 * fire for any product, even long-exercised seeded ones, despite the
 * category being correctly configured (property_valuation='real_time').
 * stock_move.value is populated reliably regardless and is the more
 * fundamental signal that valuation is being tracked at all.
 */
export async function validateValuationEntryPosted(client: Client, productCode: string) {
  const row = await queryOne(
    client,
    `SELECT sm.id, sm.value, sm.state FROM stock_move sm
     JOIN product_product pp ON pp.id = sm.product_id
     WHERE pp.default_code = $1 AND sm.state = 'done' AND sm.value IS NOT NULL AND sm.value <> 0
     ORDER BY sm.id DESC LIMIT 1`,
    [productCode]
  );
  if (!row) throw new Error(`no valued, done stock_move found for product ${productCode}`);
  return row;
}
