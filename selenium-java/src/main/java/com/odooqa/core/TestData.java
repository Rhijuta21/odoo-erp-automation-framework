package com.odooqa.core;

/** Mirrors test-data/seed_config.py — update both together when seed data changes. */
public final class TestData {
    private TestData() {
    }

    public static final String DEFAULT_PASSWORD = "QaTest@12345";

    public static final String BUSINESS_ADMIN = "qa.business.admin@example.test";
    public static final String SALES_MANAGER = "qa.sales.manager@example.test";
    public static final String SALES_REP = "qa.sales.rep@example.test";
    public static final String INVENTORY_MANAGER = "qa.inventory.manager@example.test";
    public static final String ACCOUNTANT = "qa.accountant@example.test";
    public static final String APPROVAL_MANAGER = "qa.approver@example.test";
    public static final String COMPANY2_USER = "qa.company2.user@example.test";
    public static final String PURCHASE_REQUESTER = "qa.purchase.requester@example.test";

    public static final String CUSTOMER_ONE = "QA Customer One";
    public static final String CUSTOMER_TWO = "QA Customer Two";
    public static final String VENDOR_ONE = "QA Vendor One";
    public static final String VENDOR_TWO = "QA Vendor Two";

    public static final String PRODUCT_WIDGET_STANDARD = "QA-WIDGET-STD";
    public static final String PRODUCT_WIDGET_PREMIUM = "QA-WIDGET-PRM";
    public static final String PRODUCT_SERVICE_CONSULTING = "QA-SERVICE-CONSULT";
}
