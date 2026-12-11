import { Client } from "pg";

async function queryOne(client: Client, sql: string, params: unknown[]): Promise<any> {
  const result = await client.query(sql, params);
  return result.rows[0];
}

export async function validateOrderCompany(client: Client, orderName: string, expectedCompanyName: string) {
  const order = await queryOne(
    client,
    `SELECT so.id, so.name, so.state, rc.name AS company_name
     FROM sale_order so
     JOIN res_company rc ON rc.id = so.company_id
     WHERE so.name = $1`,
    [orderName]
  );
  if (!order) throw new Error(`sale_order ${orderName} not found`);
  if (order.company_name !== expectedCompanyName) {
    throw new Error(`sale_order ${orderName} expected company=${expectedCompanyName}, got ${order.company_name}`);
  }
  return order;
}

/** The warehouse Odoo auto-assigns to a confirmed order's delivery must
 * belong to the same company as the order itself -- cross-company
 * warehouse assignment would be a real data-isolation bug. */
export async function validateDeliveryWarehouseCompany(
  client: Client,
  orderName: string,
  expectedWarehouseCode: string
) {
  const picking = await queryOne(
    client,
    `SELECT sp.id, sp.name, sw.code AS warehouse_code
     FROM stock_picking sp
     JOIN stock_picking_type spt ON spt.id = sp.picking_type_id
     JOIN stock_warehouse sw ON sw.id = spt.warehouse_id
     WHERE sp.origin = $1
     ORDER BY sp.id DESC LIMIT 1`,
    [orderName]
  );
  if (!picking) throw new Error(`no stock_picking found with origin=${orderName}`);
  if (picking.warehouse_code !== expectedWarehouseCode) {
    throw new Error(
      `delivery for ${orderName} expected warehouse=${expectedWarehouseCode}, got ${picking.warehouse_code}`
    );
  }
  return picking;
}
