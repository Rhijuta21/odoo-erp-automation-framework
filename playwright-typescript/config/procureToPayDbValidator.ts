import { Client } from "pg";

async function queryOne(client: Client, sql: string, params: unknown[]): Promise<any> {
  const result = await client.query(sql, params);
  return result.rows[0];
}

export async function validatePurchaseOrderConfirmed(client: Client, orderName: string) {
  const order = await queryOne(
    client,
    "SELECT name, state, partner_id FROM purchase_order WHERE name = $1",
    [orderName]
  );
  if (!order) throw new Error(`purchase_order ${orderName} not found`);
  return order;
}

export async function validateReceiptDone(client: Client, orderName: string) {
  const picking = await queryOne(
    client,
    "SELECT name, state FROM stock_picking WHERE origin = $1 ORDER BY id DESC LIMIT 1",
    [orderName]
  );
  if (!picking) throw new Error(`no stock_picking found with origin=${orderName}`);
  return picking;
}

export async function validateBillPostedAndPaid(client: Client, orderName: string) {
  const bill = await queryOne(
    client,
    `SELECT name, state, payment_state FROM account_move
     WHERE invoice_origin = $1 AND move_type = 'in_invoice'
     ORDER BY id DESC LIMIT 1`,
    [orderName]
  );
  if (!bill) throw new Error(`no vendor bill found with invoice_origin=${orderName}`);
  return bill;
}

export async function validatePaymentReconciled(client: Client, partnerId: number) {
  const payment = await queryOne(
    client,
    `SELECT name, state, amount FROM account_payment
     WHERE partner_id = $1 AND payment_type = 'outbound' ORDER BY id DESC LIMIT 1`,
    [partnerId]
  );
  if (!payment) throw new Error(`no outbound account_payment found for partner_id=${partnerId}`);
  return payment;
}

export async function validateFullChain(client: Client, orderName: string) {
  const purchaseOrder = await validatePurchaseOrderConfirmed(client, orderName);
  const stockPicking = await validateReceiptDone(client, orderName);
  const accountMove = await validateBillPostedAndPaid(client, orderName);
  const accountPayment = await validatePaymentReconciled(client, purchaseOrder.partner_id);
  return { purchaseOrder, stockPicking, accountMove, accountPayment };
}
