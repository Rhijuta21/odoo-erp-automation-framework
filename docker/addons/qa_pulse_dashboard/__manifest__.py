# Part of this project. See LICENSE file for full copyright and licensing details.

{
    'name': 'QA Pulse Dashboard',
    'version': '1.0',
    'category': 'Productivity',
    'summary': 'Read-only cross-app KPI dashboard, plus a refreshed brand color',
    'description': """
QA Pulse Dashboard
===================

Adds one read-only dashboard (open leads, sales orders, unpaid customer
invoices, low-stock products) pulled live from CRM, Sales, Accounting and
Inventory -- and a refreshed indigo/plum brand color for the backend UI.

Purely additive: no existing view, model, or security rule is modified,
so it cannot affect the standard app screens the QA automation suite
already covers.
    """,
    'author': 'odoo-erp-automation-framework',
    'depends': ['base', 'web', 'crm', 'sale', 'account', 'stock'],
    'data': [
        'security/ir.access.csv',
        'views/qa_pulse_dashboard_views.xml',
    ],
    'assets': {
        'web._assets_primary_variables': [
            'qa_pulse_dashboard/static/src/scss/primary_variables.scss',
        ],
        'web.assets_backend': [
            'qa_pulse_dashboard/static/src/scss/dashboard.scss',
        ],
    },
    'installable': True,
    'application': False,
    'license': 'LGPL-3',
}
