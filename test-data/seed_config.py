"""Single source of truth for seeded test data.

Both the Selenium and Playwright suites read fixed identifiers from here
(e.g. via exported JSON) instead of hardcoding emails/names in each
framework, so a seed change only has to happen once.
"""

COMPANIES = [
    {"name": "QA Prime Inc", "code": "QA1", "warehouse_code": "WH1"},
    {"name": "QA Secondary Ltd", "code": "QA2", "warehouse_code": "WH2"},
]

USERS = [
    {
        # Dedicated end-to-end persona: scoped to QA Prime Inc from
        # creation (never touches "My Company", so no company-crossover
        # risk the way switching admin's default company has), with
        # enough rights across apps to drive a full happy-path workflow
        # test. Role-restricted personas below stay narrow on purpose --
        # they're for permission-boundary scenarios, not the main flow.
        "login": "qa.business.admin@example.test",
        "name": "QA Business Admin",
        "groups": [
            "Sales / Administrator",
            "Inventory/Administrator",
            "Accounting / Administrator",
            "Purchase / Administrator",
            "Products / Create",
        ],
        "company": "QA Prime Inc",
    },
    {
        "login": "qa.sales.manager@example.test",
        "name": "QA Sales Manager",
        "groups": ["Sales / Administrator"],
        "company": "QA Prime Inc",
    },
    {
        "login": "qa.sales.rep@example.test",
        "name": "QA Sales Rep",
        "groups": ["Sales / User: All Documents"],
        "company": "QA Prime Inc",
    },
    {
        "login": "qa.inventory.manager@example.test",
        "name": "QA Inventory Manager",
        "groups": ["Inventory/Administrator"],
        "company": "QA Prime Inc",
    },
    {
        "login": "qa.accountant@example.test",
        "name": "QA Accountant",
        "groups": ["Accounting / Administrator"],
        "company": "QA Prime Inc",
    },
    {
        "login": "qa.approver@example.test",
        "name": "QA Approval Manager",
        "groups": ["Sales / Administrator"],
        "company": "QA Prime Inc",
    },
    {
        "login": "qa.company2.user@example.test",
        "name": "QA Company2 User",
        "groups": ["Sales / User: All Documents"],
        "company": "QA Secondary Ltd",
    },
    {
        # Deliberately NOT Purchase/Administrator: this persona exists to
        # prove the double-validation approval gate actually blocks
        # self-approval above PO_DOUBLE_VALIDATION_AMOUNT, which an
        # Administrator-level user could bypass.
        "login": "qa.purchase.requester@example.test",
        "name": "QA Purchase Requester",
        "groups": ["Purchase / User"],
        "company": "QA Prime Inc",
    },
]

# Purchase orders at or above this amount require a second approval
# (po_double_validation='two_step' on the company) before they leave
# "to approve" and become a real confirmed purchase order.
PO_DOUBLE_VALIDATION_AMOUNT = 500.0

CUSTOMERS = [
    {"name": "QA Customer One", "email": "qa.customer.one@example.test", "is_company": True},
    {"name": "QA Customer Two", "email": "qa.customer.two@example.test", "is_company": True},
]

VENDORS = [
    {"name": "QA Vendor One", "email": "qa.vendor.one@example.test", "is_company": True},
    {"name": "QA Vendor Two", "email": "qa.vendor.two@example.test", "is_company": True},
]

PRODUCT_CATEGORIES = [
    {"name": "QA Storable Goods"},
]

PRODUCTS = [
    {
        "name": "QA Widget Standard",
        "default_code": "QA-WIDGET-STD",
        "list_price": 100.0,
        "standard_price": 60.0,
        "type": "consu",
        "is_storable": True,
        "category": "QA Storable Goods",
        "costing_method": "fifo",
    },
    {
        "name": "QA Widget Premium",
        "default_code": "QA-WIDGET-PRM",
        "list_price": 250.0,
        "standard_price": 150.0,
        "type": "consu",
        "is_storable": True,
        "category": "QA Storable Goods",
        "costing_method": "fifo",
    },
    {
        "name": "QA Service Consulting",
        "default_code": "QA-SERVICE-CONSULT",
        "list_price": 500.0,
        "standard_price": 0.0,
        "type": "service",
        "is_storable": False,
        "category": None,
        "costing_method": None,
    },
]

DEFAULT_PASSWORD = "QaTest@12345"
