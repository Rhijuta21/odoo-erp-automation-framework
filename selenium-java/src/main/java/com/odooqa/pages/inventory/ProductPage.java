package com.odooqa.pages.inventory;

import com.odooqa.pages.common.BasePage;
import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;
import org.openqa.selenium.support.ui.WebDriverWait;

import java.time.Duration;

public class ProductPage extends BasePage {
    // The product name field renders as a <textarea> (auto-growing name
    // widget), not an <input> -- an input-tag selector silently matches
    // nothing here, unlike every other text field in this app.
    private static final By NAME_INPUT = By.cssSelector("textarea[placeholder='e.g. Cheese Burger']");
    private static final By IS_STORABLE_INPUT = By.cssSelector(".o_field_widget[name='is_storable'] input");
    private static final By CATEGORY_INPUT = By.cssSelector(".o_field_widget[name='categ_id'] input");
    private static final By DEFAULT_CODE_INPUT = By.cssSelector(".o_field_widget[name='default_code'] input");
    private static final By STANDARD_PRICE_INPUT = By.cssSelector(".o_field_widget[name='standard_price'] input");
    private static final By SAVE_BUTTON = By.cssSelector(".o_form_button_save");

    public ProductPage(WebDriver driver) {
        super(driver);
    }

    public void openNewProduct() {
        open("/odoo/inventory/products/new");
    }

    public void createStorableProduct(String name, String code, String categoryName, double cost) {
        WebElement nameInput = new WebDriverWait(driver, Duration.ofSeconds(20)).until(d -> {
            for (WebElement el : d.findElements(NAME_INPUT)) {
                if (el.isDisplayed()) {
                    return el;
                }
            }
            return null;
        });
        nameInput.clear();
        nameInput.sendKeys(name);
        jsClick(waitClickable(IS_STORABLE_INPUT));

        WebElement categoryInput = waitVisible(CATEGORY_INPUT);
        categoryInput.click();
        clickDropdownItemContaining(categoryName);

        type(DEFAULT_CODE_INPUT, code);
        type(STANDARD_PRICE_INPUT, String.valueOf(cost));
        save();
    }

    public void save() {
        try {
            WebElement saveButton = driver.findElement(SAVE_BUTTON);
            if (saveButton.isDisplayed()) {
                saveButton.click();
            }
        } catch (Exception ignored) {
        }
    }
}
