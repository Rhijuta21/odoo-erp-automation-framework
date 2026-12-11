package com.odooqa.pages.accounting;

import com.odooqa.pages.common.BasePage;
import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;

import java.util.List;

public class InvoicePage extends BasePage {
    private static final List<String> PAYMENT_STATES =
            List.of("Not Paid", "Paid", "Partially Paid", "In Payment", "Reversed");

    public InvoicePage(WebDriver driver) {
        super(driver);
    }

    public void post() {
        clickButtonByText("Confirm");
    }

    public void registerPayment() {
        WebElement payButton = wait.until(d -> {
            WebElement el = d.findElement(By.xpath("//button[normalize-space(.)='Pay']"));
            return el.isDisplayed() ? el : null;
        });
        payButton.click();
        clickButtonByText("Create Payment");
    }

    public String getPaymentState() {
        return wait.until(d -> {
            for (String state : PAYMENT_STATES) {
                List<WebElement> matches = d.findElements(
                        By.xpath("//*[not(*) and normalize-space(.)='" + state + "']"));
                for (WebElement el : matches) {
                    if (el.isDisplayed()) {
                        return state;
                    }
                }
            }
            return null;
        });
    }
}
