package com.odooqa.pages.crm;

import com.odooqa.pages.common.BasePage;
import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;
import org.openqa.selenium.support.ui.ExpectedConditions;

public class CrmLeadPage extends BasePage {
    private static final By NEW_BUTTON = By.xpath("//button[normalize-space(.)='New']");
    private static final By TITLE_INPUT = By.cssSelector("[placeholder='e.g. Product Pricing']");
    private static final By SAVE_BUTTON = By.cssSelector(".o_form_button_save");
    private static final By LIST_VIEW = By.cssSelector(".o_list_view, .o_list_renderer");

    public CrmLeadPage(WebDriver driver) {
        super(driver);
    }

    public void openLeads() {
        open("/odoo/crm");
        WebElement leadsLink = wait.until(d -> {
            WebElement el = d.findElement(By.xpath("//*[contains(@class,'o_menu_sections')]//a[normalize-space()='Leads']"));
            return el.isDisplayed() ? el : null;
        });
        leadsLink.click();
        wait.until(ExpectedConditions.visibilityOfElementLocated(LIST_VIEW));
    }

    public void createLead(String title, String customerName) {
        wait.until(ExpectedConditions.elementToBeClickable(NEW_BUTTON)).click();
        type(TITLE_INPUT, title);
        selectMany2One("partner_id", customerName);
        saveRecord();
    }

    public void saveRecord() {
        try {
            if (driver.findElement(SAVE_BUTTON).isDisplayed()) {
                driver.findElement(SAVE_BUTTON).click();
            }
        } catch (Exception ignored) {
            // autosave already handled it
        }
    }

    public void convertToOpportunity() {
        clickButtonByText("Convert to Opportunity");
        try {
            clickButtonByText("Create Opportunity");
        } catch (Exception ignored) {
            // no confirmation dialog shown
        }
    }
}
