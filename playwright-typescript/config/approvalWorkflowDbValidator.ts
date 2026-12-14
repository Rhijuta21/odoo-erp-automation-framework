import { Client } from "pg";

async function queryOne(client: Client, sql: string, params: unknown[]): Promise<any> {
  const result = await client.query(sql, params);
  return result.rows[0];
}

export async function validatePurchaseOrderState(client: Client, orderName: string, expectedState: string) {
  const order = await queryOne(
    client,
    "SELECT id, name, state, amount_total FROM purchase_order WHERE name = $1",
    [orderName]
  );
  if (!order) throw new Error(`purchase_order ${orderName} not found`);
  if (order.state !== expectedState) {
    throw new Error(`purchase_order ${orderName} expected state=${expectedState}, got ${order.state}`);
  }
  return order;
}
