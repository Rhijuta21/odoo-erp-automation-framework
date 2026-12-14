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

    /**
     * sendKeys() on a numeric field that recomputes/re-renders on every
     * keystroke (e.g. a quantity field whose line total updates live) can
     * race Owl's re-render between characters -- observed silently
     * dropping trailing digits (typing "10" landing as just "1"). Setting
     * the value directly and dispatching real input/change events sets
     * it atomically, matching Playwright's .fill() semantics instead of
     * simulating individual keystrokes.
     */
    protected void setValueAtomically(WebElement element, String value) {
        ((JavascriptExecutor) driver).executeScript(
                "var el = arguments[0]; var value = arguments[1];" +
                        "var nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;" +
                        "nativeSetter.call(el, value);" +
                        "el.dispatchEvent(new Event('input', {bubbles: true}));" +
                        "el.dispatchEvent(new Event('change', {bubbles: true}));",
                element, value);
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

    /**
     * Breadcrumb "back" navigation is inconsistent across Odoo record types
     * and can restore stale cached state either way. Look the record's id
     * up via an authenticated in-page fetch (same session, no extra auth)
     * and navigate straight to its form -- deterministic regardless of
     * breadcrumb structure. Mirrors playwright-typescript's
     * BasePage.openRecordByName.
     */
    protected void openRecordByName(String model, String name, String urlSlug) {
        String script =
                "var model = arguments[0];" +
                "var name = arguments[1];" +
                "var callback = arguments[2];" +
                "fetch('/web/dataset/call_kw', {" +
                "  method: 'POST'," +
                "  headers: {'Content-Type': 'application/json'}," +
                "  body: JSON.stringify({jsonrpc:'2.0', method:'call', params:{model: model, method:'search_read', " +
                "    args:[[['name','=',name]],['id']], kwargs:{}}})" +
                "}).then(function(r){ return r.json(); })" +
                "  .then(function(body){ callback(body.result[0].id); });";
        Object idObj = ((JavascriptExecutor) driver).executeAsyncScript(script, model, name);
        long id = ((Number) idObj).longValue();
        open("/odoo/" + urlSlug + "/" + id);
    }
}
