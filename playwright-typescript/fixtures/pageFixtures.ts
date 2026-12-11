import { test as base } from "@playwright/test";
import { LoginPage } from "../pages/common/LoginPage";
import { HomePage } from "../pages/common/HomePage";
import { CrmLeadPage } from "../pages/crm/CrmLeadPage";
import { QuotationPage } from "../pages/sales/QuotationPage";
import { DeliveryPage } from "../pages/inventory/DeliveryPage";
import { InvoicePage } from "../pages/accounting/InvoicePage";

type Pages = {
  loginPage: LoginPage;
  homePage: HomePage;
  crmLeadPage: CrmLeadPage;
  quotationPage: QuotationPage;
  deliveryPage: DeliveryPage;
  invoicePage: InvoicePage;
};

export const test = base.extend<Pages>({
  loginPage: async ({ page }, use) => {
    await use(new LoginPage(page));
  },
  homePage: async ({ page }, use) => {
    await use(new HomePage(page));
  },
  crmLeadPage: async ({ page }, use) => {
    await use(new CrmLeadPage(page));
  },
  quotationPage: async ({ page }, use) => {
    await use(new QuotationPage(page));
  },
  deliveryPage: async ({ page }, use) => {
    await use(new DeliveryPage(page));
  },
  invoicePage: async ({ page }, use) => {
    await use(new InvoicePage(page));
  },
});

export { expect } from "@playwright/test";
