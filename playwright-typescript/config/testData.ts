/**
 * Mirrors test-data/seed_config.py — update both together when seed data changes.
 */
export const TestData = {
  defaultPassword: "QaTest@12345",

  users: {
    businessAdmin: "qa.business.admin@example.test",
    salesManager: "qa.sales.manager@example.test",
    salesRep: "qa.sales.rep@example.test",
    inventoryManager: "qa.inventory.manager@example.test",
    accountant: "qa.accountant@example.test",
    approvalManager: "qa.approver@example.test",
    company2User: "qa.company2.user@example.test",
    purchaseRequester: "qa.purchase.requester@example.test",
  },

  customers: {
    customerOne: "QA Customer One",
    customerTwo: "QA Customer Two",
  },

  vendors: {
    vendorOne: "QA Vendor One",
    vendorTwo: "QA Vendor Two",
  },

  products: {
    widgetStandard: "QA-WIDGET-STD",
    widgetPremium: "QA-WIDGET-PRM",
    serviceConsulting: "QA-SERVICE-CONSULT",
  },
} as const;
