from odoo import fields, models


class QaPulseDashboard(models.Model):
    """A single, non-editable dashboard record (created once via data XML)
    whose fields are all computed live from CRM/Sales/Accounting/Inventory
    on every read -- there is nothing here for a user to create, edit, or
    delete, and no stored data of our own to seed or clean up."""

    _name = 'qa.pulse.dashboard'
    _description = 'QA Pulse Dashboard'

    name = fields.Char(default='QA Pulse', readonly=True)
    open_lead_count = fields.Integer(string='Open Leads', compute='_compute_counts')
    sale_order_count = fields.Integer(string='Sales Orders (this month)', compute='_compute_counts')
    unpaid_invoice_count = fields.Integer(string='Unpaid Customer Invoices', compute='_compute_counts')
    low_stock_product_count = fields.Integer(string='Products Out of Stock', compute='_compute_counts')

    def _compute_counts(self):
        open_lead_count = self.env['crm.lead'].search_count([
            ('type', '=', 'opportunity'), ('active', '=', True),
        ])
        first_of_month = fields.Date.today().replace(day=1)
        sale_order_count = self.env['sale.order'].search_count([
            ('date_order', '>=', first_of_month),
        ])
        unpaid_invoice_count = self.env['account.move'].search_count([
            ('move_type', '=', 'out_invoice'),
            ('state', '=', 'posted'),
            ('payment_state', 'in', ['not_paid', 'partial']),
        ])
        low_stock_product_count = self.env['product.product'].search_count([
            ('type', '=', 'consu'), ('is_storable', '=', True), ('qty_available', '<=', 0),
        ])

        for record in self:
            record.open_lead_count = open_lead_count
            record.sale_order_count = sale_order_count
            record.unpaid_invoice_count = unpaid_invoice_count
            record.low_stock_product_count = low_stock_product_count
