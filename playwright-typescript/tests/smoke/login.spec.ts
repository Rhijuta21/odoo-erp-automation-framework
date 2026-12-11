import { test, expect } from "../../fixtures/pageFixtures";
import { TestData } from "../../config/testData";

const db = process.env.ODOO_DB ?? "odoo_qa";

test.describe("Login smoke @smoke", () => {
  test("a seeded user can log into Odoo with valid credentials", async ({ loginPage, homePage }) => {
    await loginPage.open(`/web/login?db=${db}`);

    await loginPage.loginAs(TestData.users.salesManager, TestData.defaultPassword);

    await homePage.waitUntilLoaded();
    await expect(homePage.mainNavbar).toBeVisible();
  });

  test("an invalid password is rejected with a login error", async ({ loginPage }) => {
    await loginPage.open(`/web/login?db=${db}`);

    await loginPage.loginAs(TestData.users.salesManager, "wrong-password");

    await expect(loginPage.loginError).toBeVisible();
  });
});
