package com.odooqa.core;

import io.github.cdimascio.dotenv.Dotenv;

/** Central config reader: .env file, falling back to JVM/system env vars. */
public final class Config {
    private static final Dotenv DOTENV = Dotenv.configure()
            .ignoreIfMissing()
            .ignoreIfMalformed()
            .load();

    private Config() {
    }

    public static String get(String key, String defaultValue) {
        String value = System.getProperty(key);
        if (value == null) {
            value = System.getenv(key);
        }
        if (value == null) {
            value = DOTENV.get(key);
        }
        return value != null ? value : defaultValue;
    }

    public static String baseUrl() {
        return get("ODOO_URL", "http://localhost:8069");
    }

    public static String database() {
        return get("ODOO_DB", "odoo_qa");
    }

    public static String browser() {
        return get("BROWSER", "chrome");
    }

    public static boolean headless() {
        return Boolean.parseBoolean(get("HEADLESS", "true"));
    }
}
