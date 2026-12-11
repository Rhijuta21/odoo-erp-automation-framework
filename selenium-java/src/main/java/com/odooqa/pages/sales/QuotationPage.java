package com.odooqa.pages.sales;

import com.odooqa.pages.common.BasePage;
import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;
import org.openqa.selenium.support.ui.WebDriverWait;

import java.time.Duration;
import java.util.List;

public class QuotationPage extends BasePage {
    private static final By SAVE_BUTTON = By.cssSelector(".o_form_button_save");

    public QuotationPage(WebDriver driver) {
        super(driver);
    }

    public void openNewQuotation() {
        open("/odoo/sales/new");
    }

    public void reopen(String orderReference) {
        openRecordByName("sale.order", orderReference, "sales");
    }

    public void selectCustomer(String customerName) {
        selectMany2One("partner_id", customerName);
    }

    public void addOrderLine(String productCode, int quantity) {
        clickButtonByText("Add Line");

        WebElement lastRow = wait.until(d -> {
            List<WebElement> rows = d.findElements(By.xpath(
                    "//tr[.//button[@aria-label='Delete row' or @title='Delete row' or contains(text(),'delete')]]"));
            return rows.isEmpty() ? null : rows.get(rows.size() - 1);
        });
        WebElement productInput = lastRow.findElements(By.tagName("input")).get(0);
        jsClick(productInput);
        productInput.sendKeys(productCode);
        clickDropdownItemContaining(productCode);

        List<WebElement> qtyInputs = driver.findElements(By.cssSelector("div[name='product_uom_qty'] input"));
        WebElement qtyInput = qtyInputs.get(qtyInputs.size() - 1);
        qtyInput.clear();
        qtyInput.sendKeys(String.valueOf(quantity));
        qtyInput.sendKeys(org.openqa.selenium.Keys.TAB);
    }

    public void save() {
        try {
            if (driver.findElement(SAVE_BUTTON).isDisplayed()) {
                driver.findElement(SAVE_BUTTON).click();
            }
        } catch (Exception ignored) {
        }
    }

    public void confirmOrder() {
        clickButtonByText("Confirm");
    }

    public void createInvoice() {
        clickButtonByText("Create Invoice");
        clickButtonByText("Create Draft");
    }

    public void openDeliverySmartButton() {
        WebElement deliveryButton = wait.until(d -> {
            List<WebElement> buttons = d.findElements(By.xpath("//button[contains(., 'Delivery')]"));
            return buttons.isEmpty() ? null : buttons.get(0);
        });
        deliveryButton.click();
    }

    public String getOrderReference() {
        By nameField = By.cssSelector(".o_field_widget[name='name'] span");
        // Sequence assignment after confirm has real variance under load;
        // give this more room than the default wait.
        return new WebDriverWait(driver, Duration.ofSeconds(30)).until(d -> {
            for (WebElement el : d.findElements(nameField)) {
                if (el.isDisplayed() && !"New".equals(el.getText())) {
                    return el.getText().trim();
                }
            }
            return null;
        });
    }
}
