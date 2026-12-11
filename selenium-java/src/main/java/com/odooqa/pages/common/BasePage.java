package com.odooqa.pages.common;

import com.odooqa.core.Config;
import org.openqa.selenium.By;
import org.openqa.selenium.JavascriptExecutor;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;
import org.openqa.selenium.support.ui.WebDriverWait;

import java.time.Duration;
import java.util.List;

public abstract class BasePage {
    protected final WebDriver driver;
    protected final WebDriverWait wait;

    protected BasePage(WebDriver driver) {
        this.driver = driver;
        this.wait = new WebDriverWait(driver, Duration.ofSeconds(15));
    }

    /**
     * Odoo's Owl framework can leave stale/duplicate DOM nodes mid-transition,
     * so {@code ExpectedConditions.visibilityOfElementLocated} (which only
     * examines the first DOM match) can poll forever against a hidden
     * leftover node while a second, visible match exists elsewhere. Search
     * all matches for the first one actually displayed instead.
     */
    protected WebElement waitVisible(By locator) {
        return wait.until(d -> {
            for (WebElement el : d.findElements(locator)) {
                if (el.isDisplayed()) {
                    return el;
                }
            }
            return null;
        });
    }

    protected WebElement waitClickable(By locator) {
        return wait.until(d -> {
            for (WebElement el : d.findElements(locator)) {
                if (el.isDisplayed() && el.isEnabled()) {
                    return el;
                }
            }
            return null;
        });
    }

    protected void type(By locator, String text) {
        WebElement element = waitVisible(locator);
        element.clear();
        element.sendKeys(text);
    }

    protected void click(By locator) {
        waitClickable(locator).click();
    }

    public void open(String path) {
        String url = path.startsWith("http") ? path : Config.baseUrl() + path;
        driver.get(url);
    }

    protected void jsClick(WebElement element) {
        ((JavascriptExecutor) driver).executeScript("arguments[0].click();", element);
    }

    protected WebElement clickButtonByText(String text) {
        WebElement button = waitClickable(By.xpath("//button[contains(normalize-space(.), '" + text + "')]"));
        jsClick(button);
        return button;
    }

    protected void clickDropdownItemContaining(String text) {
        new WebDriverWait(driver, Duration.ofSeconds(15))
                .ignoring(org.openqa.selenium.StaleElementReferenceException.class)
                .until(d -> {
                    List<WebElement> items = d.findElements(By.xpath(
                            "//li[contains(@class,'o-autocomplete--dropdown-item')][contains(., '" + text + "')]"));
                    if (items.isEmpty()) {
                        return false;
                    }
                    items.get(0).click();
                    return true;
                });
    }

    protected void selectMany2One(String fieldName, String text) {
        By inputLocator = By.cssSelector(".o_field_widget[name='" + fieldName + "'] input");
        WebElement input = waitVisible(inputLocator);
        input.click();
        input.sendKeys(text);
        clickDropdownItemContaining(text);
    }
}
