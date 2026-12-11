import { Client } from "pg";

async function queryOne(client: Client, sql: string, params: unknown[]): Promise<any> {
  const result = await client.query(sql, params);
  return result.rows[0];
}

export async function validateSaleOrderConfirmed(client: Client, orderName: string) {
  const order = await queryOne(
    client,
    "SELECT name, state, partner_id FROM sale_order WHERE name = $1",
    [orderName]
  );
  if (!order) throw new Error(`sale_order ${orderName} not found`);
  return order;
}

export async function validateDeliveryDone(client: Client, orderName: string) {
  const picking = await queryOne(
    client,
    "SELECT name, state FROM stock_picking WHERE origin = $1 ORDER BY id DESC LIMIT 1",
    [orderName]
  );
  if (!picking) throw new Error(`no stock_picking found with origin=${orderName}`);
  return picking;
}

export async function validateInvoicePostedAndPaid(client: Client, orderName: string) {
  const invoice = await queryOne(
    client,
    `SELECT name, state, payment_state, move_type FROM account_move
     WHERE invoice_origin = $1 AND move_type = 'out_invoice'
     ORDER BY id DESC LIMIT 1`,
    [orderName]
  );
  if (!invoice) throw new Error(`no customer invoice found with invoice_origin=${orderName}`);
  return invoice;
}

export async function validatePaymentReconciled(client: Client, partnerId: number) {
  const payment = await queryOne(
    client,
    `SELECT name, state, amount FROM account_payment
     WHERE partner_id = $1 ORDER BY id DESC LIMIT 1`,
    [partnerId]
  );
  if (!payment) throw new Error(`no account_payment found for partner_id=${partnerId}`);
  return payment;
}

export async function validateFullChain(client: Client, orderName: string) {
  const saleOrder = await validateSaleOrderConfirmed(client, orderName);
  const stockPicking = await validateDeliveryDone(client, orderName);
  const accountMove = await validateInvoicePostedAndPaid(client, orderName);
  const accountPayment = await validatePaymentReconciled(client, saleOrder.partner_id);
  return { saleOrder, stockPicking, accountMove, accountPayment };
}
